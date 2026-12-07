/**
 * Transport order rules.
 *
 * An order's fulfilment state is DERIVED from the trips and stops that carry
 * it — never set directly — so completing one trip can't mark a whole order
 * delivered while other quantities are still outstanding.
 */
import { DomainError } from './errors';
import { cargoUnitLabel, formatQuantity } from './labels';
import { logActivity, nextReference, type FleetRecords, type OpContext } from './records';
import type {
  Cargo,
  Contact,
  OrderPriority,
  OrderStatus,
  Place,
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
const MANUAL_STATUSES: readonly OrderStatus[] = ['draft', 'submitted', 'cancelled'];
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
  cargo: Cargo;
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
  if (!Number.isInteger(c?.quantity) || (c?.quantity ?? 0) < 1) errors['cargo.quantity'] = 'Enter a whole number of 1 or more.';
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

function cleanPlace(p: Place): Place {
  return {
    name: p.name.trim(),
    street: trimOrUndefined(p.street),
    suburb: trimOrUndefined(p.suburb),
    city: p.city.trim(),
    province: p.province,
    postalCode: trimOrUndefined(p.postalCode),
    point: p.point,
  };
}

const cleanContact = (c: Contact): Contact => ({ name: c.name.trim(), phone: c.phone.trim(), email: trimOrUndefined(c.email) });

function cleanCargo(c: Cargo): Cargo {
  return {
    description: c.description.trim(),
    quantity: c.quantity,
    unit: c.unit,
    weightKg: c.weightKg,
    dimensions: c.dimensions,
    handling: [...new Set(c.handling)],
  };
}

function applyInput(order: TransportOrder, input: OrderInput) {
  order.clientId = input.clientId;
  order.clientReference = trimOrUndefined(input.clientReference);
  order.priority = input.priority;
  order.collection = { place: cleanPlace(input.collection.place), contact: cleanContact(input.collection.contact) };
  order.delivery = { place: cleanPlace(input.delivery.place), contact: cleanContact(input.delivery.contact) };
  order.cargo = cleanCargo(input.cargo);
  order.collectionDate = new Date(input.collectionDate).toISOString();
  order.requiredDeliveryBy = new Date(input.requiredDeliveryBy).toISOString();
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

function pushHistory(ctx: OpContext, order: TransportOrder, status: OrderStatus, note?: string) {
  order.history.push({ at: ctx.now.toISOString(), status, by: { name: ctx.actor.displayName, role: ctx.actor.role }, note });
}

/* ------------------------------------------------------------------ */
/* Manager actions                                                      */
/* ------------------------------------------------------------------ */

/** Creates an order as a draft, or confirmed straight away. */
export function createOrder(ctx: OpContext, input: OrderInput, mode: 'draft' | 'confirm'): TransportOrder {
  requireManager(ctx);
  const errors = validateOrderInput(input, { records: ctx.records, now: ctx.now, checkCollectionInPast: true });
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some order details need attention.', errors);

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
  pushHistory(ctx, order, 'draft', 'Created');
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
 * Edits an order. Once trips are planned, the client and addresses are locked
 * and the quantity can't drop below what is already allocated or delivered.
 */
export function updateOrder(ctx: OpContext, orderId: string, input: OrderInput): TransportOrder {
  requireManager(ctx);
  const order = findOrder(ctx.records, orderId);
  if (order.status === 'cancelled' || order.status === 'delivered') {
    throw new DomainError('not_allowed', `A ${order.status} order can’t be edited.`);
  }
  const errors = validateOrderInput(input, { records: ctx.records, now: ctx.now, checkCollectionInPast: false });

  const trips = tripsCarryingOrder(ctx.records.trips, order.id).filter((t) => t.status !== 'cancelled');
  if (trips.length) {
    const samePlace = (a: Place, b: Place) =>
      a.name.trim() === b.name.trim() && (a.street ?? '').trim() === (b.street ?? '').trim() && a.city.trim() === b.city.trim();
    if (input.clientId !== order.clientId) errors.clientId = 'The client can’t change once trips are planned.';
    if (!samePlace(input.collection.place, order.collection.place)) {
      errors['collection.place.name'] = 'Collection address is locked because trips are planned. Cancel those trips first.';
    }
    if (!samePlace(input.delivery.place, order.delivery.place)) {
      errors['delivery.place.name'] = 'Delivery address is locked because trips are planned. Cancel those trips first.';
    }
    const f = orderFulfilment(order, ctx.records.trips);
    const committed = f.delivered + f.allocatedOpen;
    if (input.cargo.unit !== order.cargo.unit) errors['cargo.unit'] = 'The unit can’t change once trips are planned.';
    if (input.cargo.quantity < committed) {
      errors['cargo.quantity'] = `At least ${formatQuantity(committed, order.cargo.unit)} is already planned or delivered.`;
    }
  }
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some order details need attention.', errors);

  applyInput(order, input);
  order.updatedAt = ctx.now.toISOString();
  pushHistory(ctx, order, order.status, 'Details updated');
  syncOrderStatus(ctx, order);
  logActivity(ctx, 'order_updated', `Order ${order.reference} updated`, { kind: 'order', id: order.id });
  return order;
}

/** Confirms a draft, or accepts a client request after review. */
export function confirmOrder(ctx: OpContext, orderId: string): TransportOrder {
  requireManager(ctx);
  const order = findOrder(ctx.records, orderId);
  if (order.status !== 'draft' && order.status !== 'submitted') {
    throw new DomainError('conflict', `Only draft or submitted orders can be confirmed. This order is ${order.status.replace('_', ' ')}.`);
  }
  const errors = validateOrderInput(order as unknown as OrderInput, { records: ctx.records, now: ctx.now, checkCollectionInPast: false });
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
  if (order.status === 'cancelled' || order.status === 'delivered') {
    throw new DomainError('not_allowed', `A ${order.status} order can’t be cancelled.`);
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
  /** Still to be planned on a trip. */
  unplanned: number;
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
