import { useMemo } from 'react';
import type { FleetRecords } from '@/domain/records';
import type { Client, Driver, TransportOrder, Trip, Vehicle } from '@/domain/types';
import { combineQueries } from '@/lib/combineQueries';
import {
  useActivity,
  useAlerts,
  useAmendments,
  useCompliance,
  useClients,
  useClientUsers,
  useDrivers,
  useOrders,
  useTrips,
  useVehicles,
} from '@/services/queries';

export interface OpsData extends FleetRecords {
  clientById: Map<string, Client>;
  orderById: Map<string, TransportOrder>;
  tripById: Map<string, Trip>;
  vehicleById: Map<string, Vehicle>;
  driverById: Map<string, Driver>;
}

/**
 * Every record set the manager's operations screens work with, from the same
 * shared query cache the dashboard and driver app use.
 */
export function useOpsData() {
  const state = combineQueries([
    useVehicles(),
    useDrivers(),
    useClients(),
    useClientUsers(),
    useOrders(),
    useTrips(),
    useAlerts(),
    useActivity(),
    useAmendments(),
    useCompliance(),
  ] as const);
  const data = useMemo<OpsData | undefined>(() => {
    if (!state.data) return undefined;
    const [vehicles, drivers, clients, clientUsers, orders, trips, alerts, activity, amendments, compliance] = state.data;
    return {
      amendments,
      compliance,
      vehicles,
      drivers,
      clients,
      clientUsers,
      orders,
      trips,
      alerts,
      activity,
      clientById: new Map(clients.map((c) => [c.id, c])),
      orderById: new Map(orders.map((o) => [o.id, o])),
      tripById: new Map(trips.map((t) => [t.id, t])),
      vehicleById: new Map(vehicles.map((v) => [v.id, v])),
      driverById: new Map(drivers.map((d) => [d.id, d])),
    };
  }, [state.data]);
  return { ...state, data };
}

export const driverName = (d: Driver | undefined) => (d ? `${d.firstName} ${d.lastName}` : 'Unassigned');
