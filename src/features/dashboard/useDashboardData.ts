import { useQueryClient } from '@tanstack/react-query';
import type { OperationalAlert, Trip, TransportOrder, Vehicle } from '@/domain/types';
import { combineQueries } from '@/lib/combineQueries';
import { queryKeys, useAlerts, useOrders, useTrips, useVehicles } from '@/services/queries';

export interface DashboardRecords {
  vehicles: Vehicle[];
  trips: Trip[];
  orders: TransportOrder[];
  alerts: OperationalAlert[];
}

/** The four record sets behind the headline figures, as one loading state. */
export function useDashboardData() {
  const vehicles = useVehicles();
  const trips = useTrips();
  const orders = useOrders();
  const alerts = useAlerts();
  const combined = combineQueries([vehicles, trips, orders, alerts] as const);
  const data: DashboardRecords | undefined = combined.data && {
    vehicles: combined.data[0],
    trips: combined.data[1],
    orders: combined.data[2],
    alerts: combined.data[3],
  };
  return { ...combined, data };
}

/** Refetches every fleet query (dashboard "Refresh"). */
export function useRefreshFleetData() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: queryKeys.all });
}
