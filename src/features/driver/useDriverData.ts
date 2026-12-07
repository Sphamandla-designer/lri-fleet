import { useMemo } from 'react';
import { tripsForDriver } from '@/domain/selectors';
import type { Client, Driver, Trip, TransportOrder, Vehicle } from '@/domain/types';
import { combineQueries } from '@/lib/combineQueries';
import { useClients, useDrivers, useOrders, useTrips, useVehicles } from '@/services/queries';
import { useSessionUser } from '@/state/useAuth';

export interface DriverView {
  me: Driver | undefined;
  trips: ReturnType<typeof tripsForDriver>;
  vehicleById: Map<string, Vehicle>;
  ordersFor: (trip: Trip) => TransportOrder[];
  orderById: Map<string, TransportOrder>;
  clientById: Map<string, Client>;
}

/**
 * The signed-in driver's view of the shared records. Same queries (and
 * cache) as the manager app — filtered, never copied.
 */
export function useDriverData() {
  const user = useSessionUser();
  const state = combineQueries([useTrips(), useVehicles(), useOrders(), useClients(), useDrivers()] as const);
  const view = useMemo<DriverView | undefined>(() => {
    if (!state.data) return undefined;
    const [trips, vehicles, orders, clients, drivers] = state.data;
    const orderById = new Map(orders.map((o) => [o.id, o]));
    return {
      me: drivers.find((d) => d.id === user.driverId),
      trips: tripsForDriver(trips, user.driverId),
      vehicleById: new Map(vehicles.map((v) => [v.id, v])),
      clientById: new Map(clients.map((c) => [c.id, c])),
      orderById,
      ordersFor: (trip) =>
        [...new Set(trip.stops.map((s) => s.orderId))].map((id) => orderById.get(id)).filter((o): o is TransportOrder => Boolean(o)),
    };
  }, [state.data, user.driverId]);
  return { ...state, data: view };
}
