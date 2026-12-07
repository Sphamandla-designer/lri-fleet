/**
 * Dispatch: assign an eligible vehicle and driver to a planned trip and make
 * it visible to that driver. Eligibility is re-checked here, so a stale screen
 * (or another tab) can't dispatch into a conflict.
 */
import { driverEligibility, vehicleEligibility, type Eligibility } from './eligibility';
import { DomainError } from './errors';
import { syncOrdersForTrip } from './orders';
import { logActivity, type FleetRecords, type OpContext } from './records';
import type { Trip } from './types';

export interface DispatchInput {
  vehicleId: string;
  driverId: string;
  /** The manager has reviewed every warning. Required when there are any. */
  acknowledgedWarnings: boolean;
}

export interface AssignmentCheck {
  vehicle: Eligibility;
  driver: Eligibility;
  trip: { blockers: string[]; warnings: string[] };
  canDispatch: boolean;
  warnings: string[];
}

export function checkAssignment(records: FleetRecords, trip: Trip, vehicleId: string, driverId: string, now: Date): AssignmentCheck {
  const vehicle = vehicleEligibility(records, trip, vehicleId, now);
  const driver = driverEligibility(records, trip, driverId, vehicleId, now);
  const trip_ = tripBlockers(records, trip);
  return {
    vehicle,
    driver,
    trip: trip_,
    canDispatch: vehicle.eligible && driver.eligible && trip_.blockers.length === 0,
    warnings: [...trip_.warnings, ...vehicle.warnings, ...driver.warnings],
  };
}

/** Trip-level checks that don't depend on the vehicle or driver. */
export function tripBlockers(records: FleetRecords, trip: Trip): { blockers: string[]; warnings: string[] } {
  const blockers: string[] = [];
  const warnings: string[] = [];
  if (trip.replanRequired) {
    blockers.push(`Re-plan required after amendment ${trip.replanRequired.amendmentReference}: ${trip.replanRequired.reason} Save the plan again to confirm it.`);
  }
  const orderIds = new Set(trip.stops.filter((s) => s.status !== 'cancelled').map((s) => s.orderId));
  for (const id of orderIds) {
    const order = records.orders.find((o) => o.id === id);
    if (!order) continue;
    if (order.status === 'draft' || order.status === 'submitted' || order.status === 'cancelled' || order.status === 'closed_short') {
      blockers.push(`Order ${order.reference} is ${order.status.replace('_', ' ')} and can’t be dispatched.`);
    }
    const pending = records.amendments.find((a) => a.orderId === id && a.status === 'pending');
    if (pending) warnings.push(`Amendment ${pending.reference} to ${order.reference} is awaiting review. Its changes are not reflected in this trip.`);
  }
  return { blockers, warnings };
}

export function dispatchTrip(ctx: OpContext, tripId: string, input: DispatchInput): Trip {
  if (ctx.actor.role !== 'manager') throw new DomainError('forbidden', 'Only fleet managers can dispatch trips.');
  const trip = ctx.records.trips.find((t) => t.id === tripId);
  if (!trip) throw new DomainError('not_found', 'This trip no longer exists.');
  if (trip.status !== 'planned') {
    throw new DomainError('conflict', `${trip.reference} is already ${trip.status}. Refresh to see its latest state.`);
  }
  if (!input.vehicleId || !input.driverId) throw new DomainError('invalid', 'Choose both a vehicle and a driver.');

  const check = checkAssignment(ctx.records, trip, input.vehicleId, input.driverId, ctx.now);
  const blockers = [
    ...check.trip.blockers,
    ...check.vehicle.blockers.map((b) => `Vehicle: ${b}`),
    ...check.driver.blockers.map((b) => `Driver: ${b}`),
  ];
  if (blockers.length) throw new DomainError('not_allowed', `Can’t dispatch. ${blockers.join(' ')}`);
  if (check.warnings.length && !input.acknowledgedWarnings) {
    throw new DomainError('invalid', 'Review and acknowledge the warnings before dispatching.');
  }

  const at = ctx.now.toISOString();
  const vehicle = ctx.records.vehicles.find((v) => v.id === input.vehicleId)!;
  const driver = ctx.records.drivers.find((d) => d.id === input.driverId)!;
  trip.vehicleId = vehicle.id;
  trip.driverId = driver.id;
  trip.status = 'dispatched';
  trip.dispatchedAt = at;
  trip.lastStatusUpdateAt = at;
  trip.statusHistory.push({
    status: 'dispatched',
    at,
    byName: ctx.actor.displayName,
    byRole: ctx.actor.role,
    note: `${driver.firstName} ${driver.lastName} · ${vehicle.fleetNumber} (${vehicle.registration})${check.warnings.length ? ` · ${check.warnings.length} warning(s) acknowledged` : ''}`,
  });
  syncOrdersForTrip(ctx, trip);
  const ref = { kind: 'trip', id: trip.id } as const;
  logActivity(ctx, 'vehicle_assigned', `${vehicle.fleetNumber} (${vehicle.registration}) assigned to ${trip.reference}`, ref);
  logActivity(ctx, 'driver_assigned', `${driver.firstName} ${driver.lastName} assigned to ${trip.reference}`, ref);
  logActivity(
    ctx,
    'trip_dispatched',
    `${trip.reference} dispatched to ${driver.firstName} ${driver.lastName} with ${vehicle.fleetNumber}`,
    ref,
    check.warnings.length ? check.warnings.map((w) => `Acknowledged: ${w}`) : undefined,
  );
  return trip;
}
