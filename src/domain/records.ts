import type {
  ActivityEvent,
  Client,
  ClientUser,
  Driver,
  EntityRef,
  OperationalAlert,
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

export function logActivity(ctx: OpContext, type: ActivityEvent['type'], message: string, related?: EntityRef) {
  ctx.records.activity.push({
    id: ctx.newId('ac'),
    type,
    message,
    actorName: ctx.actor.displayName,
    actorRole: ctx.actor.role,
    occurredAt: ctx.now.toISOString(),
    related,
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
