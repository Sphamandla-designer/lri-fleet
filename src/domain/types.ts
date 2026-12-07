/**
 * Shared domain model for LRI Fleet.
 *
 * These records are role-agnostic: the Fleet Manager and Driver applications
 * (and, later, the client portal) read and write the same entities. Role views
 * are derived from them (see `selectors.ts` and `access.ts`), never stored as
 * separate copies.
 *
 * Core distinction, preserved throughout:
 *   client request  → a TransportOrder with source "client_portal" and status "submitted"
 *   transport order → a TransportOrder that a manager has confirmed
 *   trip            → one vehicle movement, carrying allocations of one or more orders
 *   delivery        → the outcome recorded at one trip stop
 *
 * Identifiers are opaque strings so a future backend can use its own keys.
 */

export type ISODateString = string;

/** Roles that can sign in today. "client" is modelled in `access.ts` for the future portal. */
export type UserRole = 'manager' | 'driver';

/* ------------------------------------------------------------------ */
/* Places, contacts, tracking                                           */
/* ------------------------------------------------------------------ */

/** Where a position came from. Simulated positions must never pass as live. */
export type PositionSource = 'none' | 'simulated' | 'live';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface Place {
  /** Site name, e.g. "Durban Harbour – Pier 1". */
  name: string;
  street?: string;
  suburb?: string;
  city: string;
  province: string;
  postalCode?: string;
  point?: GeoPoint;
}

export interface Contact {
  name: string;
  phone: string;
  email?: string;
}

export interface VehiclePosition {
  source: PositionSource;
  point: GeoPoint;
  speedKph?: number;
  headingDeg?: number;
  recordedAt: ISODateString;
}

/** Who did something. Stored on history entries. */
export interface ActorRef {
  name: string;
  role: UserRole | 'client' | 'system';
}

/* ------------------------------------------------------------------ */
/* Vehicles                                                             */
/* ------------------------------------------------------------------ */

export type VehicleStatus = 'available' | 'on_trip' | 'maintenance' | 'out_of_service';

export type VehicleType = 'truck_tractor' | 'rigid_truck' | 'light_delivery';

export interface Vehicle {
  id: string;
  fleetNumber: string;
  registration: string;
  type: VehicleType;
  make: string;
  model: string;
  year: number;
  /** Payload in kg. Optional: unknown capacity is shown as missing, never assumed. */
  payloadCapacityKg?: number;
  status: VehicleStatus;
  /** Why the vehicle is in maintenance or out of service. */
  statusNote?: string;
  /** Default driver for this vehicle (not a trip assignment). */
  assignedDriverId?: string;
  odometerKm: number;
  nextServiceDueKm: number;
  licenceDiscExpiry: ISODateString;
  /** Last known position. Absent until a tracking source is connected. */
  lastPosition?: VehiclePosition;
}

/* ------------------------------------------------------------------ */
/* Drivers                                                              */
/* ------------------------------------------------------------------ */

export type DriverStatus = 'available' | 'on_trip' | 'off_duty' | 'on_leave';

/** South African driving licence codes relevant to the fleet. */
export type LicenceCode = 'B' | 'C1' | 'C' | 'EC1' | 'EC';

export interface Driver {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  licenceCode: LicenceCode;
  licenceNumber?: string;
  licenceExpiry: ISODateString;
  /** Professional driving permit. Absent when the driver holds none. */
  pdpExpiry?: ISODateString;
  status: DriverStatus;
  /** Default vehicle for this driver (not a trip assignment). */
  assignedVehicleId?: string;
  /** PrDP number, where recorded. */
  pdpNumber?: string;
  /** PrDP categories held (G goods, P passengers, D dangerous goods). Stored, not used for eligibility. */
  pdpCategories?: PrdpCategory[];
  /** Licence and PrDP changes, oldest first. Previous values are kept here. */
  changeHistory?: RecordChange[];
}

export type PrdpCategory = 'G' | 'P' | 'D';

/** One field's previous and new value, formatted for people. */
export interface FieldChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

/** A change to a record, with who made it and why. */
export interface RecordChange {
  at: ISODateString;
  by: ActorRef;
  changes: FieldChange[];
  note?: string;
}

/* ------------------------------------------------------------------ */
/* Client organisations                                                 */
/* ------------------------------------------------------------------ */

export type ClientStatus = 'active' | 'on_hold' | 'inactive';

export interface ClientContact extends Contact {
  id: string;
  role?: string;
  isPrimary: boolean;
}

/**
 * A client organisation. Orders, client users and (later) portal access are
 * all scoped to it.
 */
export interface Client {
  id: string;
  name: string;
  legalName?: string;
  registrationNumber?: string;
  vatNumber?: string;
  industry?: string;
  status: ClientStatus;
  address: Place;
  contacts: ClientContact[];
  /** Manager-only. Never exposed to client users. */
  internalNotes?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export type ClientUserRole = 'client_admin' | 'client_requester' | 'client_viewer';

/** A person at a client organisation who will use the client portal. */
export interface ClientUser {
  id: string;
  organisationId: string;
  name: string;
  email: string;
  role: ClientUserRole;
  status: 'invited' | 'active' | 'disabled';
}

/* ------------------------------------------------------------------ */
/* Transport orders                                                     */
/* ------------------------------------------------------------------ */

/**
 * draft → submitted → confirmed → scheduled → in_progress → partially_fulfilled → delivered
 *                                                     partially_fulfilled → closed_short (manager-authorised)
 *                                                                 ↘ cancelled (from any open state)
 * Statuses from "scheduled" to "delivered" are derived from trips and deliveries.
 * A draft may be incomplete: empty strings, quantity 0 and unit '' mean "not entered yet".
 */
export type OrderStatus =
  | 'draft'
  | 'submitted'
  | 'confirmed'
  | 'scheduled'
  | 'in_progress'
  | 'partially_fulfilled'
  | 'delivered'
  | 'closed_short'
  | 'cancelled';

export type OrderPriority = 'standard' | 'urgent';

export type OrderSource = 'manager' | 'client_portal';

export type CargoUnit = 'pallets' | 'units' | 'bags' | 'bundles' | 'reels' | 'cartons' | 'loads';

export type HandlingRequirement =
  | 'fragile'
  | 'keep_dry'
  | 'temperature_controlled'
  | 'hazardous'
  | 'forklift_required'
  | 'tail_lift'
  | 'do_not_stack';

export interface Dimensions {
  lengthM: number;
  widthM: number;
  heightM: number;
}

export interface Cargo {
  description: string;
  quantity: number;
  unit: CargoUnit;
  /** Total weight. Optional: missing weight is shown, never guessed. */
  weightKg?: number;
  /** Per-unit dimensions, where available. */
  dimensions?: Dimensions;
  handling: HandlingRequirement[];
}

export interface OrderHistoryEntry {
  at: ISODateString;
  status: OrderStatus;
  by: ActorRef;
  note?: string;
  /** Previous and new values for edits and amendments. */
  changes?: FieldChange[];
}

export type ShortClosureReason =
  | 'client_accepted_shortfall'
  | 'stock_unavailable'
  | 'cargo_damaged'
  | 'client_cancelled_balance'
  | 'other';

/** A manager's decision to close an order without delivering the full quantity. */
export interface ShortClosure {
  at: ISODateString;
  by: ActorRef;
  reason: ShortClosureReason;
  notes?: string;
  quantityOrdered: number;
  quantityDelivered: number;
  quantityOutstanding: number;
}

export interface TransportOrder {
  id: string;
  reference: string;
  /** Owning client organisation. */
  clientId: string;
  source: OrderSource;
  /** For portal requests: the client user who submitted it. */
  requestedByUserId?: string;
  /** The client's own PO or reference number. */
  clientReference?: string;
  status: OrderStatus;
  priority: OrderPriority;
  collection: { place: Place; contact: Contact };
  delivery: { place: Place; contact: Contact };
  cargo: Cargo;
  collectionDate: ISODateString;
  requiredDeliveryBy: ISODateString;
  specialInstructions?: string;
  /** Manager-only. Never exposed to client users or drivers. */
  internalNotes?: string;
  cancellationReason?: string;
  shortClosure?: ShortClosure;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  history: OrderHistoryEntry[];
}

/* ------------------------------------------------------------------ */
/* Order amendments                                                     */
/* ------------------------------------------------------------------ */

export type AmendmentStatus = 'pending' | 'approved' | 'rejected';

/** How an amendment affects a trip that carries the order. */
export interface AmendmentTripImpact {
  tripId: string;
  tripReference: string;
  tripStatus: TripStatus;
  /** replan: planned trip must be re-planned before dispatch.
   *  blocked: dispatched or under way — approval waits until it is cancelled or finished.
   *  none: only historic (delivered) stops, which keep their recorded values. */
  impact: 'replan' | 'blocked' | 'none';
}

/**
 * A requested change to critical fields of an order that already has trips.
 * Nothing changes on the order until a manager approves it.
 */
export interface OrderAmendment {
  id: string;
  reference: string;
  orderId: string;
  status: AmendmentStatus;
  reason: string;
  requestedAt: ISODateString;
  requestedBy: ActorRef;
  /** Field-by-field previous and requested values. */
  changes: FieldChange[];
  /** The full requested order details, applied as-is on approval. */
  proposed: unknown;
  /** Impact at the time of the request; re-checked on approval. */
  impacts: AmendmentTripImpact[];
  reviewedAt?: ISODateString;
  reviewedBy?: ActorRef;
  reviewNote?: string;
}

/* ------------------------------------------------------------------ */
/* Trips, stops and deliveries                                          */
/* ------------------------------------------------------------------ */

/**
 * planned (manager only) → dispatched → accepted → loading → in_transit ⇄ delayed
 * → delivering (at a stop) → in_transit (next stop) … → completed
 * planned / dispatched / accepted → cancelled
 */
export type TripStatus =
  | 'planned'
  | 'dispatched'
  | 'accepted'
  | 'loading'
  | 'in_transit'
  | 'delayed'
  | 'delivering'
  | 'completed'
  | 'cancelled';

export type DelayReason =
  | 'traffic'
  | 'road_closure'
  | 'weather'
  | 'vehicle_issue'
  | 'site_delay'
  | 'other';

export interface TripStatusChange {
  status: TripStatus;
  at: ISODateString;
  byName: string;
  byRole: UserRole | 'system';
  note?: string;
}

export interface TripDelay {
  reason: DelayReason;
  minutes: number;
  note?: string;
  reportedAt: ISODateString;
}

export type DeliveryOutcome = 'delivered' | 'delivered_with_exceptions' | 'failed';

export type FailedDeliveryReason =
  | 'receiver_unavailable'
  | 'site_closed'
  | 'refused_by_receiver'
  | 'damaged_cargo'
  | 'incorrect_address'
  | 'access_problem'
  | 'other';

/**
 * Reference to captured evidence. Capture is planned; the record shape is
 * ready so photos and signatures can be attached without a model change.
 */
export interface EvidenceRef {
  id: string;
  kind: 'photo' | 'signature';
  status: 'pending_capture' | 'captured';
  /** Storage location once captured (e.g. object-store key). */
  uri?: string;
  capturedAt?: ISODateString;
  /** Whether the owning client organisation may see it. */
  clientVisible: boolean;
}

export interface DeliveryRecord {
  outcome: DeliveryOutcome;
  /** Required unless the delivery failed. */
  receivedBy?: string;
  quantityDelivered: number;
  /** When the delivery actually happened (may precede recording). */
  deliveredAt: ISODateString;
  recordedAt: ISODateString;
  recordedBy: ActorRef;
  notes?: string;
  failureReason?: FailedDeliveryReason;
  evidence: EvidenceRef[];
}

export type StopStatus = 'pending' | 'arrived' | 'delivered' | 'failed' | 'cancelled';

/** One delivery point on a trip, carrying an allocation of one order. */
export interface TripStop {
  id: string;
  sequence: number;
  orderId: string;
  place: Place;
  contact?: Contact;
  /** Quantity of the order's cargo allocated to this stop. */
  quantity: number;
  /** Weight of this allocation, when the order's weight is known. */
  weightKg?: number;
  plannedArrivalAt?: ISODateString;
  status: StopStatus;
  arrivedAt?: ISODateString;
  delivery?: DeliveryRecord;
}

export interface Trip {
  id: string;
  reference: string;
  status: TripStatus;
  origin: Place;
  collectionContact?: Contact;
  stops: TripStop[];
  /** Set during dispatch. A planned trip may be unassigned. */
  vehicleId?: string;
  driverId?: string;
  plannedDepartureAt: ISODateString;
  /** Expected arrival at the final stop. */
  estimatedArrivalAt: ISODateString;
  /** Optional: unknown distance is shown as missing. */
  distanceKm?: number;
  dispatchedAt?: ISODateString;
  acceptedAt?: ISODateString;
  departedAt?: ISODateString;
  /** Arrival at the current stop (cleared when leaving for the next). */
  arrivedAt?: ISODateString;
  completedAt?: ISODateString;
  /** Driver-reported progress 0–1. NOT derived from GPS. */
  progress: number;
  lastStatusUpdateAt: ISODateString;
  statusHistory: TripStatusChange[];
  delay?: TripDelay;
  notes?: string;
  cancellationReason?: string;
  /** Set when an approved order amendment changed what this planned trip carries. Blocks dispatch until re-planned. */
  replanRequired?: { amendmentId: string; amendmentReference: string; reason: string; at: ISODateString };
  createdAt: ISODateString;
}

/* ------------------------------------------------------------------ */
/* Alerts & activity                                                    */
/* ------------------------------------------------------------------ */

export type AlertSeverity = 'critical' | 'warning' | 'info';

export type AlertCategory =
  | 'trip_delay'
  | 'vehicle_maintenance'
  | 'compliance'
  | 'order'
  | 'driver'
  | 'delivery';

export interface EntityRef {
  kind: 'vehicle' | 'driver' | 'trip' | 'order' | 'client';
  id: string;
}

export interface OperationalAlert {
  id: string;
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  message: string;
  createdAt: ISODateString;
  related?: EntityRef;
  acknowledgedAt?: ISODateString;
  acknowledgedBy?: string;
}

export type ActivityType =
  | 'client_created'
  | 'client_updated'
  | 'order_created'
  | 'order_submitted'
  | 'order_confirmed'
  | 'order_updated'
  | 'order_cancelled'
  | 'order_delivered'
  | 'trip_planned'
  | 'trip_updated'
  | 'trip_dispatched'
  | 'trip_accepted'
  | 'trip_cancelled'
  | 'trip_loading'
  | 'trip_departed'
  | 'trip_progress'
  | 'trip_delayed'
  | 'trip_resumed'
  | 'trip_arrived'
  | 'stop_delivered'
  | 'stop_failed'
  | 'trip_completed'
  | 'vehicle_status_changed'
  | 'driver_updated'
  | 'alert_acknowledged'
  | 'order_amendment_requested'
  | 'order_amendment_approved'
  | 'order_amendment_rejected'
  | 'order_closed_short'
  | 'trip_replan_required'
  | 'vehicle_assigned'
  | 'driver_assigned'
  | 'delivery_exception'
  | 'driver_licence_updated'
  | 'compliance_rules_updated';

export interface ActivityEvent {
  id: string;
  type: ActivityType;
  message: string;
  actorName: string;
  actorRole: UserRole | 'client' | 'system';
  occurredAt: ISODateString;
  related?: EntityRef;
  /** Human reference of the related record (e.g. TO-24100, TRP-1196, LRI-001). */
  reference?: string;
  /** Extra audit detail, e.g. "Licence expiry: 3 Mar 2027 → 3 Mar 2032". */
  details?: string[];
}

/* ------------------------------------------------------------------ */
/* Session                                                              */
/* ------------------------------------------------------------------ */

export interface SessionUser {
  id: string;
  displayName: string;
  role: UserRole;
  /** Links a driver login to their Driver record. */
  driverId?: string;
  /** Stage 1–3 only support demo sessions. */
  authMode: 'demo';
}
