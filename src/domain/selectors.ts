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

export function pendingOrders(orders: readonly TransportOrder[]): TransportOrder[] {
  return orders.filter((o) => o.status === 'pending');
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

/** A driver's trips, grouped for the driver app. */
export function tripsForDriver(trips: readonly Trip[], driverId: string | undefined) {
  const mine = trips.filter((t) => t.driverId === driverId);
  const byTime = (key: 'plannedDepartureAt' | 'estimatedArrivalAt') => (a: Trip, b: Trip) =>
    Date.parse(a[key]) - Date.parse(b[key]);
  return {
    active: mine.filter(isActiveTrip).sort(byTime('estimatedArrivalAt')),
    upcoming: mine.filter((t) => t.status === 'planned').sort(byTime('plannedDepartureAt')),
    completed: mine
      .filter((t) => t.status === 'completed')
      .sort((a, b) => Date.parse(b.estimatedArrivalAt) - Date.parse(a.estimatedArrivalAt)),
  };
}
