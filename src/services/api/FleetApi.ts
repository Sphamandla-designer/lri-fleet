import type { Actor, TripAction } from '@/domain/tripWorkflow';
import type {
  ActivityEvent,
  Client,
  Driver,
  OperationalAlert,
  SessionUser,
  Trip,
  TransportOrder,
  Vehicle,
} from '@/domain/types';

/**
 * The single contract between the UI and fleet data.
 *
 * Screens never import a concrete implementation: they use the query hooks in
 * `src/services/queries.ts`, which call whichever FleetApi is configured in
 * `src/services/api/index.ts`. Replacing the mock with an HTTP client
 * therefore requires no screen changes.
 */
export interface FleetApi {
  readonly kind: 'mock' | 'http';
  listVehicles(): Promise<Vehicle[]>;
  listDrivers(): Promise<Driver[]>;
  listClients(): Promise<Client[]>;
  listOrders(): Promise<TransportOrder[]>;
  listTrips(): Promise<Trip[]>;
  listAlerts(): Promise<OperationalAlert[]>;
  listActivity(options?: { limit?: number }): Promise<ActivityEvent[]>;
  acknowledgeAlert(alertId: string, by: Pick<SessionUser, 'displayName' | 'role'>): Promise<OperationalAlert>;
  /** Driver workflow step. The server validates permission and the transition. */
  performTripAction(tripId: string, action: TripAction, actor: Actor): Promise<Trip>;
  /**
   * Optional push channel: called when data changed outside this client.
   * Mock: another browser tab. Future backend: WebSocket / server-sent events.
   */
  subscribe?(onExternalChange: () => void): () => void;
}
