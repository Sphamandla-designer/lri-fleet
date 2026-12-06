import type {
  AlertSeverity,
  DelayReason,
  OrderStatus,
  TripStatus,
  VehicleStatus,
  VehicleType,
} from './types';

/** Visual tone used by status chips. Maps to design tokens, never raw colours. */
export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'critical';

export const vehicleStatusMeta: Record<VehicleStatus, { label: string; tone: Tone }> = {
  available: { label: 'Available', tone: 'success' },
  on_trip: { label: 'On trip', tone: 'info' },
  maintenance: { label: 'Maintenance', tone: 'warning' },
  out_of_service: { label: 'Out of service', tone: 'critical' },
};

export const tripStatusMeta: Record<TripStatus, { label: string; tone: Tone }> = {
  planned: { label: 'Planned', tone: 'neutral' },
  loading: { label: 'Loading', tone: 'neutral' },
  in_transit: { label: 'In transit', tone: 'info' },
  delayed: { label: 'Delayed', tone: 'critical' },
  delivering: { label: 'Delivering', tone: 'success' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const orderStatusMeta: Record<OrderStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'info' },
  delivered: { label: 'Delivered', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const alertSeverityMeta: Record<AlertSeverity, { label: string; tone: Tone }> = {
  critical: { label: 'Critical', tone: 'critical' },
  warning: { label: 'Warning', tone: 'warning' },
  info: { label: 'Info', tone: 'info' },
};

export const vehicleTypeLabel: Record<VehicleType, string> = {
  truck_tractor: 'Truck tractor',
  rigid_truck: 'Rigid truck',
  light_delivery: 'Light delivery vehicle',
};

export const delayReasonLabel: Record<DelayReason, string> = {
  traffic: 'Heavy traffic',
  road_closure: 'Road closure',
  weather: 'Weather',
  vehicle_issue: 'Vehicle issue',
  site_delay: 'Delay at loading or delivery site',
  other: 'Other',
};
