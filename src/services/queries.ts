import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ClientInput } from '@/domain/clients';
import type { DispatchInput } from '@/domain/dispatch';
import type { DriverUpdateInput, ManagedVehicleStatus } from '@/domain/fleet';
import type { OrderInput } from '@/domain/orders';
import type { TripPlanInput } from '@/domain/planning';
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
  clientUsers: () => [...queryKeys.all, 'clientUsers'] as const,
  orders: () => [...queryKeys.all, 'orders'] as const,
  trips: () => [...queryKeys.all, 'trips'] as const,
  alerts: () => [...queryKeys.all, 'alerts'] as const,
  activity: (limit?: number) => [...queryKeys.all, 'activity', { limit }] as const,
};

export const useVehicles = () => useQuery({ queryKey: queryKeys.vehicles(), queryFn: fleetApi.listVehicles });
export const useDrivers = () => useQuery({ queryKey: queryKeys.drivers(), queryFn: fleetApi.listDrivers });
export const useClients = () => useQuery({ queryKey: queryKeys.clients(), queryFn: fleetApi.listClients });
export const useClientUsers = () => useQuery({ queryKey: queryKeys.clientUsers(), queryFn: fleetApi.listClientUsers });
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

/**
 * Any operations write. Every fleet query is refreshed afterwards, because one
 * change (e.g. a dispatch) touches trips, orders, activity and the driver app.
 */
function useFleetMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.all }) });
}

export const useCreateClient = (actor: Actor) =>
  useFleetMutation(({ input, key }: { input: ClientInput; key: string }) => fleetApi.createClient(input, actor, { idempotencyKey: key }));
export const useUpdateClient = (actor: Actor) =>
  useFleetMutation(({ id, input }: { id: string; input: ClientInput }) => fleetApi.updateClient(id, input, actor));
export const useCreateOrder = (actor: Actor) =>
  useFleetMutation(({ input, mode, key }: { input: OrderInput; mode: 'draft' | 'confirm'; key: string }) =>
    fleetApi.createOrder(input, mode, actor, { idempotencyKey: key }),
  );
export const useUpdateOrder = (actor: Actor) =>
  useFleetMutation(({ id, input }: { id: string; input: OrderInput }) => fleetApi.updateOrder(id, input, actor));
export const useConfirmOrder = (actor: Actor) => useFleetMutation((id: string) => fleetApi.confirmOrder(id, actor));
export const useCancelOrder = (actor: Actor) =>
  useFleetMutation(({ id, reason }: { id: string; reason: string }) => fleetApi.cancelOrder(id, reason, actor));
export const useCreateTrip = (actor: Actor) =>
  useFleetMutation(({ input, key }: { input: TripPlanInput; key: string }) => fleetApi.createTrip(input, actor, { idempotencyKey: key }));
export const useUpdateTripPlan = (actor: Actor) =>
  useFleetMutation(({ id, input }: { id: string; input: TripPlanInput }) => fleetApi.updateTripPlan(id, input, actor));
export const useCancelTrip = (actor: Actor) =>
  useFleetMutation(({ id, reason }: { id: string; reason: string }) => fleetApi.cancelTrip(id, reason, actor));
export const useDispatchTrip = (actor: Actor) =>
  useFleetMutation(({ id, input }: { id: string; input: DispatchInput }) => fleetApi.dispatchTrip(id, input, actor));
export const useSetVehicleStatus = (actor: Actor) =>
  useFleetMutation(({ id, status, note }: { id: string; status: ManagedVehicleStatus; note?: string }) =>
    fleetApi.setVehicleStatus(id, status, note, actor),
  );
export const useUpdateDriver = (actor: Actor) =>
  useFleetMutation(({ id, input }: { id: string; input: DriverUpdateInput }) => fleetApi.updateDriver(id, input, actor));
