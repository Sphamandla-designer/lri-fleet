/**
 * Trip planning rules (manager).
 *
 * A trip collects from one site and makes one or more delivery stops. Each
 * stop carries a quantity of one order. An order can be split across trips.
 */
import { DomainError } from './errors';
import { formatQuantity } from './labels';
import {
  allocationWeight,
  orderFulfilment,
  PLANNABLE_STATUSES,
  syncOrdersForTrip,
  syncOrderStatus,
} from './orders';
import { logActivity, nextReference, type FleetRecords, type OpContext } from './records';
import type { Trip, TripStop, TransportOrder } from './types';
import { checkMaxLength, checkOptionalPositive, trimOrUndefined, type FieldErrors } from './validation';

export interface StopInput {
  orderId: string;
  quantity: number;
  plannedArrivalAt?: string;
}

export interface TripPlanInput {
  stops: StopInput[];
  plannedDepartureAt: string;
  estimatedArrivalAt: string;
  distanceKm?: number;
  notes?: string;
}

/** Trip statuses before the vehicle is loaded; the plan can still be cancelled. */
export const CANCELLABLE_TRIP_STATUSES: readonly Trip['status'][] = ['planned', 'dispatched', 'accepted'];

const sameSite = (a: TransportOrder, b: TransportOrder) =>
  a.collection.place.name.trim().toLowerCase() === b.collection.place.name.trim().toLowerCase() &&
  a.collection.place.city.trim().toLowerCase() === b.collection.place.city.trim().toLowerCase();

/** Quantity of an order still free to plan, ignoring the trip being edited. */
export function plannableQuantity(order: TransportOrder, trips: readonly Trip[], excludingTripId?: string): number {
  const others = excludingTripId ? trips.filter((t) => t.id !== excludingTripId) : trips;
  return orderFulfilment(order, others).unplanned;
}

export function validateTripPlan(records: FleetRecords, input: TripPlanInput, editingTripId?: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!input.stops.length) errors.stops = 'Add at least one delivery stop.';

  const seen = new Set<string>();
  const orders: TransportOrder[] = [];
  input.stops.forEach((stop, i) => {
    const path = `stops.${i}`;
    const order = records.orders.find((o) => o.id === stop.orderId);
    if (!order) {
      errors[`${path}.orderId`] = 'Choose an order.';
      return;
    }
    if (seen.has(order.id)) errors[`${path}.orderId`] = `${order.reference} is already on this trip. Use one stop per order.`;
    seen.add(order.id);
    orders.push(order);
    if (!PLANNABLE_STATUSES.includes(order.status)) {
      errors[`${path}.orderId`] = `${order.reference} is ${order.status.replace('_', ' ')} and can’t be planned. Confirm it first.`;
      return;
    }
    const free = plannableQuantity(order, records.trips, editingTripId);
    if (!Number.isInteger(stop.quantity) || stop.quantity < 1) errors[`${path}.quantity`] = 'Enter a whole number of 1 or more.';
    else if (stop.quantity > free) {
      errors[`${path}.quantity`] = free
        ? `Only ${formatQuantity(free, order.cargo.unit)} of ${order.reference} is left to plan.`
        : `${order.reference} is fully planned already.`;
    }
  });

  if (orders.length > 1 && !orders.every((o) => sameSite(o, orders[0]!))) {
    errors.stops = 'All orders on one trip must share the same collection site. Plan separate trips for different collection points.';
  }

  const dep = Date.parse(input.plannedDepartureAt);
  const eta = Date.parse(input.estimatedArrivalAt);
  if (!input.plannedDepartureAt || Number.isNaN(dep)) errors.plannedDepartureAt = 'Choose the planned departure.';
  if (!input.estimatedArrivalAt || Number.isNaN(eta)) errors.estimatedArrivalAt = 'Choose the expected arrival at the final stop.';
  else if (!Number.isNaN(dep) && eta <= dep) errors.estimatedArrivalAt = 'Arrival must be after departure.';

  let previous = dep;
  input.stops.forEach((stop, i) => {
    if (!stop.plannedArrivalAt) return;
    const t = Date.parse(stop.plannedArrivalAt);
    const path = `stops.${i}.plannedArrivalAt`;
    if (Number.isNaN(t)) errors[path] = 'Enter a valid date and time.';
    else if (!Number.isNaN(dep) && t <= dep) errors[path] = 'Must be after departure.';
    else if (!Number.isNaN(eta) && t > eta) errors[path] = 'Must be no later than the final arrival.';
    else if (!Number.isNaN(previous) && t < previous) errors[path] = 'Stops must be in time order.';
    if (!Number.isNaN(t)) previous = t;
  });

  checkOptionalPositive(errors, 'distanceKm', input.distanceKm, 'Distance');
  checkMaxLength(errors, 'notes', input.notes, 500);
  return errors;
}

function buildStops(ctx: OpContext, input: TripPlanInput, eta: string): TripStop[] {
  return input.stops.map((s, i) => {
    const order = ctx.records.orders.find((o) => o.id === s.orderId)!;
    const isLast = i === input.stops.length - 1;
    return {
      id: ctx.newId('st'),
      sequence: i + 1,
      orderId: order.id,
      place: order.delivery.place,
      contact: order.delivery.contact,
      quantity: s.quantity,
      weightKg: allocationWeight(order, s.quantity),
      plannedArrivalAt: s.plannedArrivalAt ? new Date(s.plannedArrivalAt).toISOString() : isLast ? eta : undefined,
      status: 'pending',
    };
  });
}

function requireManager(ctx: OpContext) {
  if (ctx.actor.role !== 'manager') throw new DomainError('forbidden', 'Only fleet managers can plan trips.');
}

export function createTrip(ctx: OpContext, input: TripPlanInput): Trip {
  requireManager(ctx);
  const errors = validateTripPlan(ctx.records, input);
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some trip details need attention.', errors);

  const at = ctx.now.toISOString();
  const first = ctx.records.orders.find((o) => o.id === input.stops[0]!.orderId)!;
  const eta = new Date(input.estimatedArrivalAt).toISOString();
  const trip: Trip = {
    id: ctx.newId('tr'),
    reference: nextReference(ctx.records.trips.map((t) => t.reference), 'TRP-', 1001),
    status: 'planned',
    origin: first.collection.place,
    collectionContact: first.collection.contact,
    stops: buildStops(ctx, input, eta),
    plannedDepartureAt: new Date(input.plannedDepartureAt).toISOString(),
    estimatedArrivalAt: eta,
    distanceKm: input.distanceKm,
    progress: 0,
    lastStatusUpdateAt: at,
    statusHistory: [{ status: 'planned', at, byName: ctx.actor.displayName, byRole: ctx.actor.role }],
    notes: trimOrUndefined(input.notes),
    createdAt: at,
  };
  ctx.records.trips.push(trip);
  syncOrdersForTrip(ctx, trip);
  const refs = [...new Set(trip.stops.map((s) => ctx.records.orders.find((o) => o.id === s.orderId)!.reference))];
  logActivity(ctx, 'trip_planned', `${trip.reference} planned for ${refs.join(', ')}`, { kind: 'trip', id: trip.id });
  return trip;
}

/** Replaces a planned trip's stops and schedule. Only before dispatch. */
export function updateTripPlan(ctx: OpContext, tripId: string, input: TripPlanInput): Trip {
  requireManager(ctx);
  const trip = ctx.records.trips.find((t) => t.id === tripId);
  if (!trip) throw new DomainError('not_found', 'This trip no longer exists.');
  if (trip.status !== 'planned') {
    throw new DomainError('not_allowed', 'Only planned trips can be edited. Cancel a dispatched trip and plan it again to change it.');
  }
  const errors = validateTripPlan(ctx.records, input, trip.id);
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some trip details need attention.', errors);

  const before = new Set(trip.stops.map((s) => s.orderId));
  const first = ctx.records.orders.find((o) => o.id === input.stops[0]!.orderId)!;
  const eta = new Date(input.estimatedArrivalAt).toISOString();
  trip.origin = first.collection.place;
  trip.collectionContact = first.collection.contact;
  trip.stops = buildStops(ctx, input, eta);
  trip.plannedDepartureAt = new Date(input.plannedDepartureAt).toISOString();
  trip.estimatedArrivalAt = eta;
  trip.distanceKm = input.distanceKm;
  trip.notes = trimOrUndefined(input.notes);
  trip.lastStatusUpdateAt = ctx.now.toISOString();
  const replanned = trip.replanRequired;
  trip.replanRequired = undefined;
  // Orders removed from the trip must be re-derived too.
  ctx.records.orders.filter((o) => before.has(o.id)).forEach((o) => syncOrderStatus(ctx, o));
  syncOrdersForTrip(ctx, trip);
  logActivity(
    ctx,
    'trip_updated',
    `${trip.reference} plan updated${replanned ? ` after amendment ${replanned.amendmentReference}` : ''}`,
    { kind: 'trip', id: trip.id },
    replanned ? [`Re-planned: ${replanned.reason}`] : undefined,
  );
  return trip;
}

export function cancelTrip(ctx: OpContext, tripId: string, reason: string): Trip {
  requireManager(ctx);
  const trip = ctx.records.trips.find((t) => t.id === tripId);
  if (!trip) throw new DomainError('not_found', 'This trip no longer exists.');
  const trimmed = reason?.trim() ?? '';
  if (!trimmed) throw new DomainError('invalid', 'Give a reason for cancelling.', { reason: 'Give a reason for cancelling.' });
  if (trimmed.length > 280) throw new DomainError('invalid', 'Keep the reason under 280 characters.', { reason: 'Keep the reason under 280 characters.' });
  if (!CANCELLABLE_TRIP_STATUSES.includes(trip.status)) {
    throw new DomainError(
      'not_allowed',
      trip.status === 'cancelled' || trip.status === 'completed'
        ? `This trip is already ${trip.status}.`
        : 'This trip is already under way and can’t be cancelled here. Contact the driver.',
    );
  }
  const wasDispatched = trip.status !== 'planned';
  const at = ctx.now.toISOString();
  trip.status = 'cancelled';
  trip.cancellationReason = trimmed;
  trip.replanRequired = undefined;
  trip.stops.forEach((s) => (s.status = 'cancelled'));
  trip.statusHistory.push({ status: 'cancelled', at, byName: ctx.actor.displayName, byRole: ctx.actor.role, note: trimmed });
  trip.lastStatusUpdateAt = at;
  syncOrdersForTrip(ctx, trip);
  const driver = ctx.records.drivers.find((d) => d.id === trip.driverId);
  logActivity(
    ctx,
    'trip_cancelled',
    `${trip.reference} cancelled${wasDispatched && driver ? ` — ${driver.firstName} ${driver.lastName} no longer assigned` : ''}`,
    { kind: 'trip', id: trip.id },
    [`Reason: ${trimmed}`],
  );
  return trip;
}
