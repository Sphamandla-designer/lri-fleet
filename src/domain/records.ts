import type { ComplianceSettings } from './compliance';
import type {
  ActivityEvent,
  Client,
  ClientUser,
  Driver,
  EntityRef,
  OperationalAlert,
  OrderAmendment,
  SessionUser,
  Trip,
  TransportOrder,
  Vehicle,
} from './types';

/** Every record set the operations rules read and write. */
export interface FleetRecords {
  vehicles: Vehicle[];
  drivers: Driver[];
  clients: Client[];
  clientUsers: ClientUser[];
  orders: TransportOrder[];
  trips: Trip[];
  alerts: OperationalAlert[];
  activity: ActivityEvent[];
  amendments: OrderAmendment[];
  compliance: ComplianceSettings;
}

export type Actor = Pick<SessionUser, 'displayName' | 'role' | 'driverId'>;

/**
 * Everything a rule needs to apply a change. Rules mutate `records` in place;
 * callers pass a working copy and commit only on success.
 */
export interface OpContext {
  records: FleetRecords;
  actor: Actor;
  now: Date;
  newId: (prefix: string) => string;
}

/** The human reference of a record: order / trip reference, fleet number, or name. */
export function referenceOf(records: FleetRecords, ref: EntityRef | undefined): string | undefined {
  if (!ref) return undefined;
  switch (ref.kind) {
    case 'order':
      return records.orders.find((o) => o.id === ref.id)?.reference;
    case 'trip':
      return records.trips.find((t) => t.id === ref.id)?.reference;
    case 'vehicle':
      return records.vehicles.find((v) => v.id === ref.id)?.fleetNumber;
    case 'driver': {
      const d = records.drivers.find((x) => x.id === ref.id);
      return d ? `${d.firstName} ${d.lastName}` : undefined;
    }
    case 'client':
      return records.clients.find((c) => c.id === ref.id)?.name;
  }
}

/**
 * Appends an audit / activity record: who (actor), when (now), what (type and
 * message), which record (related + its human reference) and optional details.
 */
export function logActivity(ctx: OpContext, type: ActivityEvent['type'], message: string, related?: EntityRef, details?: string[]) {
  ctx.records.activity.push({
    id: ctx.newId('ac'),
    type,
    message,
    actorName: ctx.actor.displayName,
    actorRole: ctx.actor.role,
    occurredAt: ctx.now.toISOString(),
    related,
    reference: referenceOf(ctx.records, related),
    details: details?.length ? details : undefined,
  });
}

export function raiseAlert(ctx: OpContext, alert: Omit<OperationalAlert, 'id' | 'createdAt'>) {
  ctx.records.alerts.push({ ...alert, id: ctx.newId('al'), createdAt: ctx.now.toISOString() });
}

/** Next reference in a sequence, e.g. nextReference(["TRP-1194"], "TRP-") → "TRP-1195". */
export function nextReference(existing: readonly string[], prefix: string, start: number): string {
  const max = existing.reduce((m, ref) => {
    const n = Number(ref.slice(prefix.length));
    return ref.startsWith(prefix) && Number.isFinite(n) ? Math.max(m, n) : m;
  }, start - 1);
  return `${prefix}${max + 1}`;
}
