import type { ClientInput } from '@/domain/clients';
import type { DispatchInput } from '@/domain/dispatch';
import type { ComplianceSettings } from '@/domain/compliance';
import type { DriverLicenceInput, DriverUpdateInput, ManagedVehicleStatus } from '@/domain/fleet';
import type { OrderInput } from '@/domain/orders';
import type { TripPlanInput } from '@/domain/planning';
import type { Actor } from '@/domain/records';
import type { TripAction } from '@/domain/tripWorkflow';
import type {
  ActivityEvent,
  Client,
  ClientUser,
  Driver,
  OperationalAlert,
  OrderAmendment,
  SessionUser,
  ShortClosureReason,
  Trip,
  TransportOrder,
  Vehicle,
} from '@/domain/types';

/** Create calls carry a client-generated key so a double submit creates one record. */
export interface CreateOptions {
  idempotencyKey?: string;
}

/**
 * The single contract between the UI and fleet data.
 *
 * Screens never import a concrete implementation: they use the query hooks in
 * `src/services/queries.ts`, which call whichever FleetApi is configured in
 * `src/services/api/index.ts`. Replacing the mock with an HTTP client
 * therefore requires no screen changes. The server is the authority for every
 * rule; the client runs the same domain rules only for instant feedback.
 */
export interface FleetApi {
  readonly kind: 'mock' | 'http';
  listVehicles(): Promise<Vehicle[]>;
  listDrivers(): Promise<Driver[]>;
  listClients(): Promise<Client[]>;
  /** Future client-portal accounts (read-only in Stage 3). */
  listClientUsers(): Promise<ClientUser[]>;
  listOrders(): Promise<TransportOrder[]>;
  listTrips(): Promise<Trip[]>;
  listAlerts(): Promise<OperationalAlert[]>;
  listAmendments(): Promise<OrderAmendment[]>;
  /** Licence / vehicle compatibility and expiry thresholds (unconfirmed defaults until LRI confirms). */
  getCompliance(): Promise<ComplianceSettings>;
  listActivity(options?: { limit?: number }): Promise<ActivityEvent[]>;
  acknowledgeAlert(alertId: string, by: Pick<SessionUser, 'displayName' | 'role'>): Promise<OperationalAlert>;

  /* Manager operations */
  createClient(input: ClientInput, actor: Actor, options?: CreateOptions): Promise<Client>;
  updateClient(clientId: string, input: ClientInput, actor: Actor): Promise<Client>;
  createOrder(input: OrderInput, mode: 'draft' | 'confirm', actor: Actor, options?: CreateOptions): Promise<TransportOrder>;
  /** Direct edit. `confirm` saves a draft and confirms it in one step. Critical fields of orders with trips are refused: use requestAmendment. */
  updateOrder(orderId: string, input: OrderInput, actor: Actor, options?: { confirm?: boolean }): Promise<TransportOrder>;
  /** Manager-authorised closure of an order that will not be delivered in full. */
  closeOrderShort(orderId: string, input: { reason: ShortClosureReason; notes?: string }, actor: Actor): Promise<TransportOrder>;
  requestAmendment(orderId: string, input: OrderInput, reason: string, actor: Actor): Promise<OrderAmendment>;
  approveAmendment(amendmentId: string, note: string | undefined, actor: Actor): Promise<OrderAmendment>;
  rejectAmendment(amendmentId: string, reason: string, actor: Actor): Promise<OrderAmendment>;
  confirmOrder(orderId: string, actor: Actor): Promise<TransportOrder>;
  cancelOrder(orderId: string, reason: string, actor: Actor): Promise<TransportOrder>;
  createTrip(input: TripPlanInput, actor: Actor, options?: CreateOptions): Promise<Trip>;
  updateTripPlan(tripId: string, input: TripPlanInput, actor: Actor): Promise<Trip>;
  cancelTrip(tripId: string, reason: string, actor: Actor): Promise<Trip>;
  dispatchTrip(tripId: string, input: DispatchInput, actor: Actor): Promise<Trip>;
  setVehicleStatus(vehicleId: string, status: ManagedVehicleStatus, note: string | undefined, actor: Actor): Promise<Vehicle>;
  updateDriver(driverId: string, input: DriverUpdateInput, actor: Actor): Promise<Driver>;
  updateDriverLicence(driverId: string, input: DriverLicenceInput, actor: Actor): Promise<Driver>;
  updateCompliance(input: ComplianceSettings, actor: Actor): Promise<ComplianceSettings>;

  /** Driver workflow step. The server validates permission and the transition. */
  performTripAction(tripId: string, action: TripAction, actor: Actor): Promise<Trip>;
  /**
   * Optional push channel: called when data changed outside this client.
   * Mock: another browser tab on this device. Future backend: WebSocket / SSE.
   */
  subscribe?(onExternalChange: () => void): () => void;
}
