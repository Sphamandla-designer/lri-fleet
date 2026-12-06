import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Actor, TripAction } from '@/domain/tripWorkflow';
import type { SessionUser } from '@/domain/types';
import { fleetApi } from './api';

/**
 * Query keys are the shared cache for every role. A record fetched by the
 * manager dashboard is the same record a driver screen will read.
 */
export const queryKeys = {
  all: ['fleet'] as const,
  vehicles: () => [...queryKeys.all, 'vehicles'] as const,
  drivers: () => [...queryKeys.all, 'drivers'] as const,
  clients: () => [...queryKeys.all, 'clients'] as const,
  orders: () => [...queryKeys.all, 'orders'] as const,
  trips: () => [...queryKeys.all, 'trips'] as const,
  alerts: () => [...queryKeys.all, 'alerts'] as const,
  activity: (limit?: number) => [...queryKeys.all, 'activity', { limit }] as const,
};

export const useVehicles = () => useQuery({ queryKey: queryKeys.vehicles(), queryFn: fleetApi.listVehicles });
export const useDrivers = () => useQuery({ queryKey: queryKeys.drivers(), queryFn: fleetApi.listDrivers });
export const useClients = () => useQuery({ queryKey: queryKeys.clients(), queryFn: fleetApi.listClients });
export const useOrders = () => useQuery({ queryKey: queryKeys.orders(), queryFn: fleetApi.listOrders });
export const useTrips = () => useQuery({ queryKey: queryKeys.trips(), queryFn: fleetApi.listTrips });
export const useAlerts = () => useQuery({ queryKey: queryKeys.alerts(), queryFn: fleetApi.listAlerts });
export const useActivity = (limit?: number) =>
  useQuery({ queryKey: queryKeys.activity(limit), queryFn: () => fleetApi.listActivity({ limit }) });

export function useAcknowledgeAlert(user: Pick<SessionUser, 'displayName' | 'role'>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (alertId: string) => fleetApi.acknowledgeAlert(alertId, user),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.alerts() });
      void qc.invalidateQueries({ queryKey: [...queryKeys.all, 'activity'] });
    },
  });
}

/**
 * Driver workflow step. On success every fleet query is refreshed, so the
 * dashboard, alerts and activity reflect the change for every role.
 */
export function useTripAction(actor: Actor) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ tripId, action }: { tripId: string; action: TripAction }) =>
      fleetApi.performTripAction(tripId, action, actor),
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.all }),
  });
}
