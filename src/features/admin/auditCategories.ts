import type { ActivityType } from '@/domain/types';

export type AuditFilter = 'key' | 'orders' | 'dispatch' | 'deliveries' | 'fleet' | 'all';

/** The operational decisions LRI asked to be auditable. */
export const KEY_AUDIT_EVENTS: readonly ActivityType[] = [
  'order_confirmed',
  'order_amendment_requested',
  'order_amendment_approved',
  'order_amendment_rejected',
  'trip_planned',
  'vehicle_assigned',
  'driver_assigned',
  'trip_dispatched',
  'order_cancelled',
  'trip_cancelled',
  'delivery_exception',
  'order_closed_short',
  'driver_licence_updated',
  'compliance_rules_updated',
];

const GROUP: Record<Exclude<AuditFilter, 'key' | 'all'>, readonly ActivityType[]> = {
  orders: ['client_created', 'client_updated', 'order_created', 'order_submitted', 'order_confirmed', 'order_updated', 'order_cancelled', 'order_amendment_requested', 'order_amendment_approved', 'order_amendment_rejected'],
  dispatch: ['trip_planned', 'trip_updated', 'trip_replan_required', 'vehicle_assigned', 'driver_assigned', 'trip_dispatched', 'trip_accepted', 'trip_cancelled'],
  deliveries: ['trip_loading', 'trip_departed', 'trip_progress', 'trip_delayed', 'trip_resumed', 'trip_arrived', 'stop_delivered', 'stop_failed', 'delivery_exception', 'trip_completed', 'order_delivered', 'order_closed_short'],
  fleet: ['vehicle_status_changed', 'driver_updated', 'driver_licence_updated', 'compliance_rules_updated', 'alert_acknowledged'],
};

export function inAuditFilter(type: ActivityType, filter: AuditFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'key') return KEY_AUDIT_EVENTS.includes(type);
  return GROUP[filter].includes(type);
}

export const AUDIT_FILTER_LABEL: Record<AuditFilter, string> = {
  key: 'Key decisions',
  orders: 'Orders',
  dispatch: 'Planning & dispatch',
  deliveries: 'Deliveries',
  fleet: 'Fleet & drivers',
  all: 'All',
};
