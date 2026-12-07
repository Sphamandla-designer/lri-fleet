import type {
  AlertSeverity,
  OperationalAlert,
  Trip,
  TripStatus,
  TransportOrder,
  Vehicle,
  VehicleStatus,
} from './types';

/** Trip statuses that count as "active" on the operations dashboard. */
export const ACTIVE_TRIP_STATUSES: readonly TripStatus[] = [
  'loading',
  'in_transit',
  'delayed',
  'delivering',
];

export const VEHICLE_STATUS_ORDER: readonly VehicleStatus[] = [
  'available',
  'on_trip',
  'maintenance',
  'out_of_service',
];

const SEVERITY_RANK: Record<AlertSeverity, number> = { critical: 0, warning: 1, info: 2 };

export function isActiveTrip(trip: Trip): boolean {
  return ACTIVE_TRIP_STATUSES.includes(trip.status);
}

export function countVehiclesByStatus(vehicles: readonly Vehicle[]): Record<VehicleStatus, number> {
  const counts: Record<VehicleStatus, number> = {
    available: 0,
    on_trip: 0,
    maintenance: 0,
    out_of_service: 0,
  };
  for (const v of vehicles) counts[v.status] += 1;
  return counts;
}

/** Orders waiting on the manager: client requests to review, confirmed orders not yet fully planned. */
export const AWAITING_ACTION_ORDER_STATUSES: readonly TransportOrder['status'][] = ['submitted', 'confirmed'];

export function pendingOrders(orders: readonly TransportOrder[]): TransportOrder[] {
  return orders.filter((o) => AWAITING_ACTION_ORDER_STATUSES.includes(o.status));
}

/** Unacknowledged alerts, most severe first, then newest first. */
export function openAlerts(alerts: readonly OperationalAlert[]): OperationalAlert[] {
  return alerts
    .filter((a) => !a.acknowledgedAt)
    .sort(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
}

/** Delayed trips first, then by soonest ETA. */
export function sortActiveTrips(trips: readonly Trip[]): Trip[] {
  return trips
    .filter(isActiveTrip)
    .sort(
      (a, b) =>
        Number(b.status === 'delayed') - Number(a.status === 'delayed') ||
        Date.parse(a.estimatedArrivalAt) - Date.parse(b.estimatedArrivalAt),
    );
}

export interface DashboardSummary {
  totalVehicles: number;
  vehiclesByStatus: Record<VehicleStatus, number>;
  activeTrips: number;
  delayedTrips: number;
  pendingOrders: number;
  urgentPendingOrders: number;
  openAlerts: number;
  criticalAlerts: number;
}

export function buildDashboardSummary(input: {
  vehicles: readonly Vehicle[];
  trips: readonly Trip[];
  orders: readonly TransportOrder[];
  alerts: readonly OperationalAlert[];
}): DashboardSummary {
  const active = input.trips.filter(isActiveTrip);
  const pending = pendingOrders(input.orders);
  const open = openAlerts(input.alerts);
  return {
    totalVehicles: input.vehicles.length,
    vehiclesByStatus: countVehiclesByStatus(input.vehicles),
    activeTrips: active.length,
    delayedTrips: active.filter((t) => t.status === 'delayed').length,
    pendingOrders: pending.length,
    urgentPendingOrders: pending.filter((o) => o.priority === 'urgent').length,
    openAlerts: open.length,
    criticalAlerts: open.filter((a) => a.severity === 'critical').length,
  };
}

/**
 * A driver's trips, grouped for the driver app. Planned trips are manager-only
 * until dispatched; cancelled ones disappear from the driver's lists.
 */
export function tripsForDriver(trips: readonly Trip[], driverId: string | undefined) {
  const mine = driverId ? trips.filter((t) => t.driverId === driverId && t.status !== 'planned' && t.status !== 'cancelled') : [];
  const byTime = (key: 'plannedDepartureAt' | 'estimatedArrivalAt') => (a: Trip, b: Trip) =>
    Date.parse(a[key]) - Date.parse(b[key]);
  return {
    active: mine.filter(isActiveTrip).sort(byTime('estimatedArrivalAt')),
    upcoming: mine.filter((t) => t.status === 'dispatched' || t.status === 'accepted').sort(byTime('plannedDepartureAt')),
    completed: mine
      .filter((t) => t.status === 'completed')
      .sort((a, b) => Date.parse(b.completedAt ?? b.estimatedArrivalAt) - Date.parse(a.completedAt ?? a.estimatedArrivalAt)),
  };
}

/** Trips awaiting dispatch, soonest departure first. */
export function tripsAwaitingDispatch(trips: readonly Trip[]): Trip[] {
  return trips.filter((t) => t.status === 'planned').sort((a, b) => Date.parse(a.plannedDepartureAt) - Date.parse(b.plannedDepartureAt));
}
