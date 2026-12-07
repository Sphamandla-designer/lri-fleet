/**
 * Transport order rules.
 *
 * An order's fulfilment state is DERIVED from the trips and stops that carry
 * it — never set directly — so completing one trip can't mark a whole order
 * delivered while other quantities are still outstanding.
 */
import { DomainError } from './errors';
import { cargoUnitLabel, formatQuantity, handlingLabel } from './labels';
import { logActivity, nextReference, type FleetRecords, type OpContext } from './records';
import type {
  Cargo,
  CargoUnit,
  Contact,
  FieldChange,
  OrderPriority,
  OrderStatus,
  Place,
  ShortClosureReason,
  Trip,
  TransportOrder,
} from './types';
import {
  checkMaxLength,
  checkOptionalPositive,
  checkPhone,
  checkRequired,
  isBlank,
  trimOrUndefined,
  type FieldErrors,
} from './validation';

/** Statuses a manager sets directly; the rest are derived from trips. */
const MANUAL_STATUSES: readonly OrderStatus[] = ['draft', 'submitted', 'cancelled', 'closed_short'];
/** Orders that can no longer change. */
export const CLOSED_STATUSES: readonly OrderStatus[] = ['delivered', 'closed_short', 'cancelled'];
/** Orders that can have trips planned against them. */
export const PLANNABLE_STATUSES: readonly OrderStatus[] = ['confirmed', 'scheduled', 'in_progress', 'partially_fulfilled'];
const STARTED_TRIP: readonly Trip['status'][] = ['loading', 'in_transit', 'delayed', 'delivering', 'completed'];

export const SPECIAL_INSTRUCTIONS_MAX = 500;

/* ------------------------------------------------------------------ */
/* Input & validation                                                   */
/* ------------------------------------------------------------------ */

export interface OrderInput {
  clientId: string;
  clientReference?: string;
  priority: OrderPriority;
  collection: { place: Place; contact: Contact };
  delivery: { place: Place; contact: Contact };
  /** Quantity may be missing (undefined) and unit '' while drafting. */
  cargo: Omit<Cargo, 'quantity' | 'unit'> & { quantity?: number; unit: CargoUnit | '' };
  collectionDate: string;
  requiredDeliveryBy: string;
  specialInstructions?: string;
  internalNotes?: string;
}

export function validatePlace(errors: FieldErrors, path: string, place: Partial<Place> | undefined) {
  checkRequired(errors, `${path}.name`, place?.name, 'Enter the site or business name.');
  checkRequired(errors, `${path}.street`, place?.street, 'Enter the street address.');
  checkRequired(errors, `${path}.city`, place?.city, 'Enter the town or city.');
  checkRequired(errors, `${path}.province`, place?.province, 'Choose the province.');
  if (place?.postalCode && !/^\d{4}$/.test(place.postalCode.trim())) errors[`${path}.postalCode`] = 'Postal codes have 4 digits.';
}

function validateContact(errors: FieldErrors, path: string, contact: Partial<Contact> | undefined) {
  checkRequired(errors, `${path}.name`, contact?.name, 'Enter the contact person’s name.');
  checkPhone(errors, `${path}.phone`, contact?.phone);
}

export function validateOrderInput(
  input: OrderInput,
  opts: { records: Pick<FleetRecords, 'clients'>; now: Date; checkCollectionInPast: boolean },
): FieldErrors {
  const errors: FieldErrors = {};
  const client = opts.records.clients.find((c) => c.id === input.clientId);
  if (!input.clientId) errors.clientId = 'Choose the client.';
  else if (!client) errors.clientId = 'This client no longer exists.';
  else if (client.status !== 'active') errors.clientId = `${client.name} is ${client.status === 'on_hold' ? 'on hold' : 'inactive'}. New orders can’t be accepted.`;

  checkMaxLength(errors, 'clientReference', input.clientReference, 40);
  validatePlace(errors, 'collection.place', input.collection?.place);
  validateContact(errors, 'collection.contact', input.collection?.contact);
  validatePlace(errors, 'delivery.place', input.delivery?.place);
  validateContact(errors, 'delivery.contact', input.delivery?.contact);

  const c = input.cargo;
  checkRequired(errors, 'cargo.description', c?.description, 'Describe the cargo.');
  checkMaxLength(errors, 'cargo.description', c?.description, 160);
  if (c?.quantity === undefined || Number.isNaN(c.quantity)) errors['cargo.quantity'] = 'Enter the quantity.';
  else if (!Number.isInteger(c.quantity) || c.quantity < 1) errors['cargo.quantity'] = 'Enter a whole number of 1 or more.';
  else if (c.quantity > 10_000) errors['cargo.quantity'] = 'Check the quantity — it is unusually large.';
  if (!c?.unit || !(c.unit in cargoUnitLabel)) errors['cargo.unit'] = 'Choose a unit.';
  checkOptionalPositive(errors, 'cargo.weightKg', c?.weightKg, 'Weight');
  if (c?.dimensions) {
    const d = c.dimensions;
    if (![d.lengthM, d.widthM, d.heightM].every((n) => Number.isFinite(n) && n > 0)) {
      errors['cargo.dimensions'] = 'Enter length, width and height, or leave all three empty.';
    }
  }

  const collection = Date.parse(input.collectionDate);
  const deliverBy = Date.parse(input.requiredDeliveryBy);
  if (!input.collectionDate || Number.isNaN(collection)) errors.collectionDate = 'Choose the collection date and time.';
  else if (opts.checkCollectionInPast && collection < opts.now.getTime() - 3_600_000) {
    errors.collectionDate = 'Collection can’t be in the past.';
  }
  if (!input.requiredDeliveryBy || Number.isNaN(deliverBy)) errors.requiredDeliveryBy = 'Choose the required delivery date and time.';
  else if (!Number.isNaN(collection) && deliverBy <= collection) errors.requiredDeliveryBy = 'Delivery must be after collection.';

  checkMaxLength(errors, 'specialInstructions', input.specialInstructions, SPECIAL_INSTRUCTIONS_MAX);
  checkMaxLength(errors, 'internalNotes', input.internalNotes, SPECIAL_INSTRUCTIONS_MAX);
  return errors;
}

/**
 * Errors that stop a DRAFT from being saved: no client, numbers that can't be
 * stored, or text that is too long. Missing information is allowed in a draft
 * and reported by `orderIssues` instead.
 */
export function validateDraftInput(input: OrderInput, records: Pick<FleetRecords, 'clients'>): FieldErrors {
  const full = validateOrderInput(input, { records, now: new Date(0), checkCollectionInPast: false });
  const errors: FieldErrors = {};
  for (const [key, message] of Object.entries(full)) {
    const typedQuantity = key === 'cargo.quantity' && input.cargo.quantity !== undefined && !Number.isNaN(input.cargo.quantity);
    const badNumber = typedQuantity || key === 'cargo.weightKg' || key === 'cargo.dimensions';
    if (key === 'clientId' || badNumber || message.startsWith('Keep this under')) errors[key] = message;
  }
  if (input.cargo.quantity !== undefined && Number.isNaN(input.cargo.quantity)) errors['cargo.quantity'] = 'Enter a whole number of 1 or more.';
  return errors;
}

/** Order → form input. Draft placeholders (quantity 0, unit '') become "not entered". */
export function orderToInput(o: TransportOrder): OrderInput {
  return {
    clientId: o.clientId,
    clientReference: o.clientReference,
    priority: o.priority,
    collection: o.collection,
    delivery: o.delivery,
    cargo: { ...o.cargo, quantity: o.cargo.quantity > 0 ? o.cargo.quantity : undefined },
    collectionDate: o.collectionDate,
    requiredDeliveryBy: o.requiredDeliveryBy,
    specialInstructions: o.specialInstructions,
    internalNotes: o.internalNotes,
  };
}

/** What still needs attention before an order can be confirmed (empty when complete). */
export function orderIssues(order: TransportOrder, records: Pick<FleetRecords, 'clients'>, now: Date): FieldErrors {
  return validateOrderInput(orderToInput(order), { records, now, checkCollectionInPast: true });
}

/** People-friendly names for order fields, used for missing-information lists and change history. */
export const ORDER_FIELD_LABEL: Record<string, string> = {
  clientId: 'Client',
  clientReference: 'Client reference',
  priority: 'Priority',
  'collection.place': 'Collection address',
  'collection.contact': 'Collection contact',
  'delivery.place': 'Delivery address',
  'delivery.contact': 'Delivery contact',
  'cargo.description': 'Cargo description',
  'cargo.quantity': 'Quantity',
  'cargo.unit': 'Unit',
  'cargo.weightKg': 'Total weight',
  'cargo.dimensions': 'Dimensions',
  'cargo.handling': 'Handling requirements',
  collectionDate: 'Collection date',
  requiredDeliveryBy: 'Required delivery date',
  specialInstructions: 'Special instructions',
  internalNotes: 'Internal notes',
};

/** "collection.place.city" → "Collection address" */
export function orderFieldLabel(key: string): string {
  const parts = key.split('.');
  for (let n = parts.length; n > 0; n--) {
    const label = ORDER_FIELD_LABEL[parts.slice(0, n).join('.')];
    if (label) return label;
  }
  return key;
}

function cleanPlace(p: Place): Place {
  return {
    name: (p.name ?? '').trim(),
    street: trimOrUndefined(p.street),
    suburb: trimOrUndefined(p.suburb),
    city: (p.city ?? '').trim(),
    province: p.province ?? '',
    postalCode: trimOrUndefined(p.postalCode),
    point: p.point,
  };
}

const cleanContact = (c: Contact): Contact => ({ name: (c.name ?? '').trim(), phone: (c.phone ?? '').trim(), email: trimOrUndefined(c.email) });

function cleanCargo(c: OrderInput['cargo']): Cargo {
  return {
    description: (c.description ?? '').trim(),
    // 0 and '' are draft placeholders for "not entered yet".
    quantity: c.quantity !== undefined && Number.isFinite(c.quantity) ? c.quantity : 0,
    unit: c.unit as CargoUnit,
    weightKg: c.weightKg,
    dimensions: c.dimensions,
    handling: [...new Set(c.handling)],
  };
}

const toIso = (v: string) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : '');

/* ------------------------------------------------------------------ */
/* Change tracking                                                      */
/* ------------------------------------------------------------------ */

/** Fields that define the transport arrangement. Once trips exist they change only through an amendment. */
export const CRITICAL_FIELDS = [
  'collection.place',
  'collection.contact',
  'delivery.place',
  'delivery.contact',
  'cargo.description',
  'cargo.quantity',
  'cargo.unit',
  'cargo.weightKg',
  'cargo.dimensions',
  'cargo.handling',
  'collectionDate',
  'requiredDeliveryBy',
  'specialInstructions',
] as const;

/** Fields that can never change once trips exist (create a new order instead). */
export const HARD_LOCKED_FIELDS = ['clientId', 'cargo.unit'] as const;

const fmtDate = (iso: string) =>
  iso && !Number.isNaN(Date.parse(iso))
    ? new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
    : '';
const fmtPlace = (p: Place) => [p.name, p.street, p.suburb, p.city, p.province, p.postalCode].map((x) => x?.trim()).filter(Boolean).join(', ');
const fmtContact = (c: Contact) => [c.name?.trim(), c.phone?.trim()].filter(Boolean).join(' · ');

/** Every tracked field, formatted for comparison and display. */
function formatFields(v: OrderInput, records: Pick<FleetRecords, 'clients'>): Record<string, string> {
  const c = v.cargo;
  return {
    clientId: records.clients.find((x) => x.id === v.clientId)?.name ?? '',
    clientReference: v.clientReference?.trim() ?? '',
    priority: v.priority === 'urgent' ? 'Urgent' : 'Standard',
    'collection.place': fmtPlace(v.collection.place),
    'collection.contact': fmtContact(v.collection.contact),
    'delivery.place': fmtPlace(v.delivery.place),
    'delivery.contact': fmtContact(v.delivery.contact),
    'cargo.description': c.description?.trim() ?? '',
    'cargo.quantity': c.quantity !== undefined && Number.isFinite(c.quantity) && c.quantity > 0 ? String(c.quantity) : '',
    'cargo.unit': c.unit ? cargoUnitLabel[c.unit] : '',
    'cargo.weightKg': c.weightKg !== undefined && Number.isFinite(c.weightKg) ? `${c.weightKg.toLocaleString('en-ZA')} kg` : '',
    'cargo.dimensions': c.dimensions ? `${c.dimensions.lengthM} × ${c.dimensions.widthM} × ${c.dimensions.heightM} m` : '',
    'cargo.handling': [...c.handling].sort().map((h) => handlingLabel[h]).join(', '),
    collectionDate: fmtDate(v.collectionDate),
    requiredDeliveryBy: fmtDate(v.requiredDeliveryBy),
    specialInstructions: v.specialInstructions?.trim() ?? '',
    internalNotes: v.internalNotes?.trim() ?? '',
  };
}

/** Field-by-field differences between an order and new details. */
export function diffOrder(order: TransportOrder, input: OrderInput, records: Pick<FleetRecords, 'clients'>): FieldChange[] {
  const before = formatFields(orderToInput(order), records);
  const after = formatFields(input, records);
  return Object.keys(ORDER_FIELD_LABEL)
    .filter((k) => before[k] !== after[k])
    .map((k) => ({ field: k, label: ORDER_FIELD_LABEL[k]!, from: before[k] || 'Not set', to: after[k] || 'Not set' }));
}

export const describeChange = (c: FieldChange) => `${c.label}: ${c.from} → ${c.to}`;

/** Trips (not cancelled) that carry the order. Their existence locks critical fields. */
export const activeTripsForOrder = (trips: readonly Trip[], orderId: string) =>
  tripsCarryingOrder(trips, orderId).filter((t) => t.status !== 'cancelled');

export function applyInput(order: TransportOrder, input: OrderInput) {
  order.clientId = input.clientId;
  order.clientReference = trimOrUndefined(input.clientReference);
  order.priority = input.priority;
  order.collection = { place: cleanPlace(input.collection.place), contact: cleanContact(input.collection.contact) };
  order.delivery = { place: cleanPlace(input.delivery.place), contact: cleanContact(input.delivery.contact) };
  order.cargo = cleanCargo(input.cargo);
  order.collectionDate = toIso(input.collectionDate);
  order.requiredDeliveryBy = toIso(input.requiredDeliveryBy);
  order.specialInstructions = trimOrUndefined(input.specialInstructions);
  order.internalNotes = trimOrUndefined(input.internalNotes);
}

function requireManager(ctx: OpContext) {
  if (ctx.actor.role !== 'manager') throw new DomainError('forbidden', 'Only fleet managers can manage transport orders.');
}

function findOrder(records: FleetRecords, id: string) {
  const order = records.orders.find((o) => o.id === id);
  if (!order) throw new DomainError('not_found', 'This order no longer exists.');
  return order;
}

export function pushHistory(ctx: OpContext, order: TransportOrder, status: OrderStatus, note?: string, changes?: FieldChange[]) {
  order.history.push({
    at: ctx.now.toISOString(),
    status,
    by: { name: ctx.actor.displayName, role: ctx.actor.role },
    note,
    changes: changes?.length ? changes : undefined,
  });
}

/* ------------------------------------------------------------------ */
/* Manager actions                                                      */
/* ------------------------------------------------------------------ */

/**
 * Creates an order as a draft (may be incomplete) or confirmed straight away
 * (must pass full validation).
 */
export function createOrder(ctx: OpContext, input: OrderInput, mode: 'draft' | 'confirm'): TransportOrder {
  requireManager(ctx);
  const errors =
    mode === 'draft'
      ? validateDraftInput(input, ctx.records)
      : validateOrderInput(input, { records: ctx.records, now: ctx.now, checkCollectionInPast: true });
  if (Object.keys(errors).length) {
    throw new DomainError('invalid', mode === 'draft' ? 'This draft can’t be saved yet.' : 'Some order details need attention.', errors);
  }

  const at = ctx.now.toISOString();
  const order = {
    id: ctx.newId('or'),
    reference: nextReference(ctx.records.orders.map((o) => o.reference), 'TO-', 24001),
    source: 'manager',
    status: mode === 'draft' ? 'draft' : 'confirmed',
    createdAt: at,
    updatedAt: at,
    history: [],
  } as unknown as TransportOrder;
  applyInput(order, input);
  const missing = mode === 'draft' ? Object.keys(orderIssues(order, ctx.records, ctx.now)).length : 0;
  pushHistory(ctx, order, 'draft', missing ? `Created — ${missing} item${missing > 1 ? 's' : ''} still missing` : 'Created');
  if (mode === 'confirm') pushHistory(ctx, order, 'confirmed');
  ctx.records.orders.push(order);

  const client = ctx.records.clients.find((c) => c.id === order.clientId);
  logActivity(
    ctx,
    mode === 'confirm' ? 'order_confirmed' : 'order_created',
    `Order ${order.reference} ${mode === 'confirm' ? 'confirmed' : 'saved as draft'} for ${client?.name ?? 'client'}`,
    { kind: 'order', id: order.id },
  );
  return order;
}

/**
 * Edits an order directly.
 *  - Drafts: saved even if incomplete (`confirm: true` saves and confirms in one step).
 *  - Confirmed orders without trips: full validation; previous values kept in history.
 *  - Orders with trips: only non-critical fields (client reference, priority,
 *    internal notes) change here. Critical changes go through an amendment
 *    (`amendments.ts`), so a confirmed transport arrangement is never silently overwritten.
 */
export function updateOrder(ctx: OpContext, orderId: string, input: OrderInput, opts: { confirm?: boolean } = {}): TransportOrder {
  requireManager(ctx);
  const order = findOrder(ctx.records, orderId);
  if (CLOSED_STATUSES.includes(order.status)) {
    throw new DomainError('not_allowed', `A ${order.status.replace('_', ' ')} order can’t be edited.`);
  }
  const isDraft = order.status === 'draft';
  if (opts.confirm && !isDraft && order.status !== 'submitted') throw new DomainError('conflict', 'This order is already confirmed.');

  const errors =
    isDraft && !opts.confirm
      ? validateDraftInput(input, ctx.records)
      : validateOrderInput(input, { records: ctx.records, now: ctx.now, checkCollectionInPast: Boolean(opts.confirm) });

  const changes = diffOrder(order, input, ctx.records);
  if (activeTripsForOrder(ctx.records.trips, order.id).length) {
    const critical = changes.filter((c) => (CRITICAL_FIELDS as readonly string[]).includes(c.field) || (HARD_LOCKED_FIELDS as readonly string[]).includes(c.field));
    if (critical.length) {
      throw new DomainError(
        'not_allowed',
        `Trips are planned for this order, so ${critical.map((c) => c.label.toLowerCase()).join(', ')} can only change through an amendment request.`,
      );
    }
  }
  if (Object.keys(errors).length) {
    throw new DomainError('invalid', opts.confirm ? 'Complete the missing order details before confirming.' : 'Some order details need attention.', errors);
  }

  applyInput(order, input);
  order.updatedAt = ctx.now.toISOString();
  if (changes.length) pushHistory(ctx, order, order.status, 'Details updated', changes);
  const ref = { kind: 'order', id: order.id } as const;
  if (changes.length) logActivity(ctx, 'order_updated', `Order ${order.reference} updated`, ref, changes.map(describeChange));
  if (opts.confirm) {
    const wasRequest = order.status === 'submitted';
    order.status = 'confirmed';
    pushHistory(ctx, order, 'confirmed', wasRequest ? 'Client request approved' : undefined);
    logActivity(ctx, 'order_confirmed', `Order ${order.reference} confirmed`, ref);
  } else {
    syncOrderStatus(ctx, order);
  }
  return order;
}

/** Confirms a draft, or accepts a client request after review. */
export function confirmOrder(ctx: OpContext, orderId: string): TransportOrder {
  requireManager(ctx);
  const order = findOrder(ctx.records, orderId);
  if (order.status !== 'draft' && order.status !== 'submitted') {
    throw new DomainError('conflict', `Only draft or submitted orders can be confirmed. This order is ${order.status.replace('_', ' ')}.`);
  }
  const errors = orderIssues(order, ctx.records, ctx.now);
  if (Object.keys(errors).length) {
    throw new DomainError('invalid', 'Complete the missing order details before confirming.', errors);
  }
  const wasRequest = order.status === 'submitted';
  order.status = 'confirmed';
  order.updatedAt = ctx.now.toISOString();
  pushHistory(ctx, order, 'confirmed', wasRequest ? 'Client request approved' : undefined);
  logActivity(
    ctx,
    'order_confirmed',
    wasRequest ? `Client request ${order.reference} approved` : `Order ${order.reference} confirmed`,
    { kind: 'order', id: order.id },
  );
  return order;
}

/**
 * Cancels an order (or rejects a client request). Planned trips that only
 * carry this order are cancelled with it; trips already dispatched or under
 * way must be dealt with first.
 */
export function cancelOrder(ctx: OpContext, orderId: string, reason: string): TransportOrder {
  requireManager(ctx);
  const order = findOrder(ctx.records, orderId);
  if (isBlank(reason)) throw new DomainError('invalid', 'Give a reason for cancelling.', { reason: 'Give a reason for cancelling.' });
  if (reason.trim().length > 280) throw new DomainError('invalid', 'Keep the reason under 280 characters.', { reason: 'Keep the reason under 280 characters.' });
  if (CLOSED_STATUSES.includes(order.status)) {
    throw new DomainError('not_allowed', `A ${order.status.replace('_', ' ')} order can’t be cancelled.`);
  }
  const trips = tripsCarryingOrder(ctx.records.trips, order.id).filter((t) => t.status !== 'cancelled');
  const blocking = trips.filter((t) => t.status !== 'planned');
  if (blocking.length) {
    throw new DomainError(
      'not_allowed',
      `Trips ${blocking.map((t) => t.reference).join(', ')} are already dispatched or under way. Cancel those trips first, or wait for them to finish.`,
    );
  }
  const shared = trips.filter((t) => t.stops.some((s) => s.orderId !== order.id && s.status !== 'cancelled'));
  if (shared.length) {
    throw new DomainError(
      'not_allowed',
      `Planned trip ${shared.map((t) => t.reference).join(', ')} also carries other orders. Edit that trip to remove this order first.`,
    );
  }

  const at = ctx.now.toISOString();
  for (const trip of trips) {
    trip.status = 'cancelled';
    trip.cancellationReason = `Order ${order.reference} cancelled`;
    trip.stops.forEach((s) => (s.status = 'cancelled'));
    trip.statusHistory.push({ status: 'cancelled', at, byName: ctx.actor.displayName, byRole: ctx.actor.role, note: trip.cancellationReason });
    trip.lastStatusUpdateAt = at;
  }
  const wasRequest = order.status === 'submitted';
  order.status = 'cancelled';
  order.cancellationReason = reason.trim();
  order.updatedAt = at;
  pushHistory(ctx, order, 'cancelled', `${wasRequest ? 'Request rejected' : 'Cancelled'}: ${reason.trim()}`);
  logActivity(
    ctx,
    'order_cancelled',
    `${wasRequest ? 'Client request' : 'Order'} ${order.reference} ${wasRequest ? 'rejected' : 'cancelled'}${trips.length ? ` with ${trips.length} planned trip${trips.length > 1 ? 's' : ''}` : ''}`,
    { kind: 'order', id: order.id },
  );
  return order;
}

/* ------------------------------------------------------------------ */
/* Fulfilment                                                           */
/* ------------------------------------------------------------------ */

export function tripsCarryingOrder(trips: readonly Trip[], orderId: string): Trip[] {
  return trips.filter((t) => t.stops.some((s) => s.orderId === orderId));
}

export interface OrderFulfilment {
  ordered: number;
  delivered: number;
  /** Quantity on stops that failed; it needs replanning. */
  failed: number;
  /** Allocated on open stops (not yet delivered or failed). */
  allocatedOpen: number;
  /** Of `allocatedOpen`, the part on trips already under way. */
  onTheRoad: number;
  /** Still to be planned on a trip (includes failed and short quantities). */
  unplanned: number;
  /** Ordered minus delivered: what the client has not yet received. */
  outstanding: number;
}

export function orderFulfilment(order: TransportOrder, trips: readonly Trip[]): OrderFulfilment {
  let delivered = 0;
  let failed = 0;
  let allocatedOpen = 0;
  let onTheRoad = 0;
  for (const trip of trips) {
    if (trip.status === 'cancelled') continue;
    for (const stop of trip.stops) {
      if (stop.orderId !== order.id) continue;
      if (stop.status === 'delivered') {
        delivered += stop.delivery?.quantityDelivered ?? stop.quantity;
        // An exception delivery may leave a shortfall to plan again.
        failed += stop.quantity - (stop.delivery?.quantityDelivered ?? stop.quantity);
      } else if (stop.status === 'failed') {
        failed += stop.quantity;
      } else if (stop.status === 'pending' || stop.status === 'arrived') {
        allocatedOpen += stop.quantity;
        if (STARTED_TRIP.includes(trip.status)) onTheRoad += stop.quantity;
      }
    }
  }
  const ordered = order.cargo.quantity;
  return {
    ordered,
    delivered,
    failed,
    allocatedOpen,
    onTheRoad,
    unplanned: Math.max(0, ordered - delivered - allocatedOpen),
    outstanding: Math.max(0, ordered - delivered),
  };
}

/** The order status implied by its trips (manual statuses are kept). */
export function deriveOrderStatus(order: TransportOrder, trips: readonly Trip[]): OrderStatus {
  if (MANUAL_STATUSES.includes(order.status)) return order.status;
  const f = orderFulfilment(order, trips);
  if (f.delivered >= f.ordered) return 'delivered';
  if (f.delivered > 0) return 'partially_fulfilled';
  if (f.onTheRoad > 0) return 'in_progress';
  if (f.allocatedOpen > 0) return 'scheduled';
  return 'confirmed';
}

/** Re-derives an order's status after a trip change and records the change. */
export function syncOrderStatus(ctx: OpContext, order: TransportOrder) {
  const next = deriveOrderStatus(order, ctx.records.trips);
  if (next === order.status) return;
  order.status = next;
  order.updatedAt = ctx.now.toISOString();
  order.history.push({ at: ctx.now.toISOString(), status: next, by: { name: 'LRI Fleet', role: 'system' } });
  if (next === 'delivered') {
    logActivity(ctx, 'order_delivered', `Order ${order.reference} fully delivered`, { kind: 'order', id: order.id });
  }
}

export function syncOrdersForTrip(ctx: OpContext, trip: Trip) {
  const ids = new Set(trip.stops.map((s) => s.orderId));
  ctx.records.orders.filter((o) => ids.has(o.id)).forEach((o) => syncOrderStatus(ctx, o));
}

/** Weight carried by a stop, when the order's total weight is known. */
export function allocationWeight(order: TransportOrder, quantity: number): number | undefined {
  if (order.cargo.weightKg === undefined) return undefined;
  return Math.round((order.cargo.weightKg * quantity) / order.cargo.quantity);
}

/* ------------------------------------------------------------------ */
/* Short-delivery closure                                               */
/* ------------------------------------------------------------------ */

export const SHORT_CLOSURE_NOTES_MAX = 500;

/** Why an order can't be closed short right now, or null when it can. */
export function shortClosureBlocker(order: TransportOrder, trips: readonly Trip[]): string | null {
  if (CLOSED_STATUSES.includes(order.status)) return `This order is already ${order.status.replace('_', ' ')}.`;
  if (order.status === 'draft' || order.status === 'submitted') return 'Only confirmed orders can be closed short.';
  const f = orderFulfilment(order, trips);
  if (f.outstanding === 0) return 'Nothing is outstanding on this order.';
  if (f.delivered === 0 && f.failed === 0) return 'Nothing has been delivered or attempted yet. Cancel the order instead.';
  if (f.allocatedOpen > 0) {
    return `${formatQuantity(f.allocatedOpen, order.cargo.unit)} is still on open trips. Cancel those trips or wait for their deliveries first.`;
  }
  return null;
}

/**
 * A manager authorises closing an order without delivering the full quantity.
 * Never automatic: a short delivery leaves the order open for re-planning
 * until someone takes this decision.
 */
export function closeOrderShort(ctx: OpContext, orderId: string, input: { reason: ShortClosureReason; notes?: string }): TransportOrder {
  requireManager(ctx);
  const order = findOrder(ctx.records, orderId);
  const blocker = shortClosureBlocker(order, ctx.records.trips);
  if (blocker) throw new DomainError('not_allowed', blocker);
  const errors: FieldErrors = {};
  const reasons: ShortClosureReason[] = ['client_accepted_shortfall', 'stock_unavailable', 'cargo_damaged', 'client_cancelled_balance', 'other'];
  if (!reasons.includes(input.reason)) errors.reason = 'Choose why the order is being closed short.';
  if (input.reason === 'other' && isBlank(input.notes)) errors.notes = 'Explain the reason.';
  checkMaxLength(errors, 'notes', input.notes, SHORT_CLOSURE_NOTES_MAX);
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some details need attention.', errors);

  const f = orderFulfilment(order, ctx.records.trips);
  const by = { name: ctx.actor.displayName, role: ctx.actor.role };
  order.shortClosure = {
    at: ctx.now.toISOString(),
    by,
    reason: input.reason,
    notes: trimOrUndefined(input.notes),
    quantityOrdered: f.ordered,
    quantityDelivered: f.delivered,
    quantityOutstanding: f.outstanding,
  };
  order.status = 'closed_short';
  order.updatedAt = ctx.now.toISOString();
  const summary = `${formatQuantity(f.delivered, order.cargo.unit)} of ${formatQuantity(f.ordered, order.cargo.unit)} delivered; ${formatQuantity(f.outstanding, order.cargo.unit)} not delivered`;
  pushHistory(ctx, order, 'closed_short', `Closed short — authorised by ${by.name}. ${summary}.`);
  logActivity(ctx, 'order_closed_short', `Order ${order.reference} closed short`, { kind: 'order', id: order.id }, [
    summary,
    `Reason: ${SHORT_CLOSURE_REASON_LABEL[input.reason]}`,
    ...(order.shortClosure.notes ? [`Notes: ${order.shortClosure.notes}`] : []),
  ]);
  return order;
}

export const SHORT_CLOSURE_REASON_LABEL: Record<ShortClosureReason, string> = {
  client_accepted_shortfall: 'Client accepted the shortfall',
  stock_unavailable: 'Balance not available for collection',
  cargo_damaged: 'Balance damaged or written off',
  client_cancelled_balance: 'Client cancelled the balance',
  other: 'Other',
};
