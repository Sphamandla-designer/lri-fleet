import type {
  AlertSeverity,
  CargoUnit,
  ClientStatus,
  ClientUserRole,
  DelayReason,
  DeliveryOutcome,
  DriverStatus,
  FailedDeliveryReason,
  HandlingRequirement,
  LicenceCode,
  OrderStatus,
  StopStatus,
  TripStatus,
  VehicleStatus,
  VehicleType,
} from './types';

/** Visual tone used by status chips. Maps to design tokens, never raw colours. */
export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'critical';

type Meta = { label: string; tone: Tone };

export const vehicleStatusMeta: Record<VehicleStatus, Meta> = {
  available: { label: 'Available', tone: 'success' },
  on_trip: { label: 'On trip', tone: 'info' },
  maintenance: { label: 'Maintenance', tone: 'warning' },
  out_of_service: { label: 'Out of service', tone: 'critical' },
};

export const driverStatusMeta: Record<DriverStatus, Meta> = {
  available: { label: 'Available', tone: 'success' },
  on_trip: { label: 'On trip', tone: 'info' },
  off_duty: { label: 'Off duty', tone: 'neutral' },
  on_leave: { label: 'On leave', tone: 'warning' },
};

export const tripStatusMeta: Record<TripStatus, Meta> = {
  planned: { label: 'Planned', tone: 'neutral' },
  dispatched: { label: 'Dispatched', tone: 'info' },
  accepted: { label: 'Accepted', tone: 'info' },
  loading: { label: 'Loading', tone: 'neutral' },
  in_transit: { label: 'In transit', tone: 'info' },
  delayed: { label: 'Delayed', tone: 'critical' },
  delivering: { label: 'Delivering', tone: 'success' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const stopStatusMeta: Record<StopStatus, Meta> = {
  pending: { label: 'Pending', tone: 'neutral' },
  arrived: { label: 'Arrived', tone: 'info' },
  delivered: { label: 'Delivered', tone: 'success' },
  failed: { label: 'Failed', tone: 'critical' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const orderStatusMeta: Record<OrderStatus, Meta> = {
  draft: { label: 'Draft', tone: 'neutral' },
  submitted: { label: 'Awaiting review', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'info' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'info' },
  partially_fulfilled: { label: 'Partially fulfilled', tone: 'warning' },
  delivered: { label: 'Delivered', tone: 'success' },
  closed_short: { label: 'Closed short', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const alertSeverityMeta: Record<AlertSeverity, Meta> = {
  critical: { label: 'Critical', tone: 'critical' },
  warning: { label: 'Warning', tone: 'warning' },
  info: { label: 'Info', tone: 'info' },
};

export const clientStatusMeta: Record<ClientStatus, Meta> = {
  active: { label: 'Active', tone: 'success' },
  on_hold: { label: 'On hold', tone: 'warning' },
  inactive: { label: 'Inactive', tone: 'neutral' },
};

export const deliveryOutcomeMeta: Record<DeliveryOutcome, Meta> = {
  delivered: { label: 'Delivered', tone: 'success' },
  delivered_with_exceptions: { label: 'Delivered with exceptions', tone: 'warning' },
  failed: { label: 'Delivery failed', tone: 'critical' },
};

export const vehicleTypeLabel: Record<VehicleType, string> = {
  truck_tractor: 'Truck tractor',
  rigid_truck: 'Rigid truck',
  light_delivery: 'Light delivery vehicle',
};

export const licenceCodeLabel: Record<LicenceCode, string> = {
  B: 'Code B',
  C1: 'Code C1',
  C: 'Code C',
  EC1: 'Code EC1',
  EC: 'Code EC',
};

export const delayReasonLabel: Record<DelayReason, string> = {
  traffic: 'Heavy traffic',
  road_closure: 'Road closure',
  weather: 'Weather',
  vehicle_issue: 'Vehicle issue',
  site_delay: 'Delay at loading or delivery site',
  other: 'Other',
};

export const failedReasonLabel: Record<FailedDeliveryReason, string> = {
  receiver_unavailable: 'Receiver not available',
  site_closed: 'Site closed',
  refused_by_receiver: 'Refused by receiver',
  damaged_cargo: 'Cargo damaged',
  incorrect_address: 'Incorrect address',
  access_problem: 'No access to site',
  other: 'Other',
};

export const cargoUnitLabel: Record<CargoUnit, string> = {
  pallets: 'Pallets',
  units: 'Units',
  bags: 'Bags',
  bundles: 'Bundles',
  reels: 'Reels',
  cartons: 'Cartons',
  loads: 'Loads',
};

export const handlingLabel: Record<HandlingRequirement, string> = {
  fragile: 'Fragile',
  keep_dry: 'Keep dry',
  temperature_controlled: 'Temperature controlled',
  hazardous: 'Hazardous goods',
  forklift_required: 'Forklift required',
  tail_lift: 'Tail-lift required',
  do_not_stack: 'Do not stack',
};

export const clientUserRoleLabel: Record<ClientUserRole, string> = {
  client_admin: 'Administrator',
  client_requester: 'Requester',
  client_viewer: 'Viewer',
};

export const SA_PROVINCES = [
  'Eastern Cape',
  'Free State',
  'Gauteng',
  'KwaZulu-Natal',
  'Limpopo',
  'Mpumalanga',
  'North West',
  'Northern Cape',
  'Western Cape',
] as const;

/** "22 pallets", "1 reel" */
export function formatQuantity(quantity: number, unit: CargoUnit | ''): string {
  // Drafts may not have a unit yet.
  if (!cargoUnitLabel[unit as CargoUnit]) return String(quantity);
  const label = cargoUnitLabel[unit as CargoUnit].toLowerCase();
  return `${quantity} ${quantity === 1 ? label.replace(/s$/, '') : label}`;
}
