import { createSampleDataset, type FleetDataset } from '@/data/sampleData';
import { createClient, updateClient } from '@/domain/clients';
import { dispatchTrip } from '@/domain/dispatch';
import { DomainError, type DomainErrorCode } from '@/domain/errors';
import { approveAmendment, rejectAmendment, requestAmendment } from '@/domain/amendments';
import { DEFAULT_COMPLIANCE, updateCompliance } from '@/domain/compliance';
import { setVehicleStatus, updateDriver, updateDriverLicence } from '@/domain/fleet';
import { cancelOrder, closeOrderShort, confirmOrder, createOrder, updateOrder } from '@/domain/orders';
import { cancelTrip, createTrip, updateTripPlan } from '@/domain/planning';
import type { Actor, OpContext } from '@/domain/records';
import { applyTripAction } from '@/domain/tripWorkflow';
import { prototypeSettings } from '@/state/prototypeSettings';
import { ApiError } from './errors';
import type { FleetApi } from './FleetApi';

const EMPTY: FleetDataset = {
  vehicles: [],
  drivers: [],
  clients: [],
  clientUsers: [],
  orders: [],
  trips: [],
  alerts: [],
  activity: [],
  amendments: [],
  compliance: DEFAULT_COMPLIANCE,
};

/** v4: Stage 3 refinement (amendments, compliance settings). Older saved data is ignored. */
const STORAGE_KEY = 'lri-fleet:mock-db:v4';
/** Sample timestamps are relative to "now"; reseed stale demo data. */
const MAX_AGE_MS = 12 * 3_600_000;

const STATUS_FOR: Record<DomainErrorCode, number> = {
  not_found: 404,
  forbidden: 403,
  conflict: 409,
  not_allowed: 422,
  invalid: 422,
};

interface StoredDb {
  seededAt: number;
  data: FleetDataset;
  /** Idempotency key → id of the record it created. */
  created?: Record<string, string>;
}

const clone = <T,>(value: T): T => structuredClone(value);

export interface MockFleetApi extends FleetApi {
  /** Restores fresh sample data (and clears the saved copy). */
  reset(seed?: FleetDataset): void;
}

export interface MockOptions {
  seed?: FleetDataset;
  /**
   * Save data in localStorage so it survives reloads and is shared between
   * tabs — this simulates a shared backend for the demo.
   */
  persist?: boolean;
}

function readStored(): StoredDb | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDb;
    if (!parsed?.data?.trips || !parsed.data.amendments || !parsed.data.compliance || Date.now() - parsed.seededAt > MAX_AGE_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * In-memory FleetApi backed by fictional sample data.
 * Simulates latency and honours the prototype scenario (normal / empty / error).
 */
export function createMockFleetApi({ seed, persist = false }: MockOptions = {}): MockFleetApi {
  let seededAt = Date.now();
  let db: FleetDataset;
  let created: Record<string, string> = {};
  const stored = persist ? readStored() : null;
  if (stored) {
    db = stored.data;
    seededAt = stored.seededAt;
    created = stored.created ?? {};
  } else {
    db = clone(seed ?? createSampleDataset());
  }

  let counter = 0;
  const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;
  const listeners = new Set<() => void>();

  const save = () => {
    if (!persist) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ seededAt, data: db, created } satisfies StoredDb));
    } catch {
      /* storage full or unavailable — keep working in memory */
    }
  };
  if (persist && !stored) save();

  if (persist && typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== STORAGE_KEY) return;
      const next = readStored();
      db = next?.data ?? clone(createSampleDataset());
      seededAt = next?.seededAt ?? Date.now();
      created = next?.created ?? {};
      listeners.forEach((l) => l());
    });
  }

  async function respond<T>(select: (data: FleetDataset) => T): Promise<T> {
    const { scenario, latencyMs } = prototypeSettings.get();
    if (latencyMs > 0) await new Promise((r) => setTimeout(r, latencyMs));
    if (scenario === 'error') {
      throw new ApiError('The fleet data service could not be reached. (Simulated error)', {
        status: 503,
      });
    }
    return clone(select(scenario === 'empty' ? EMPTY : db));
  }

  /** Runs a write against a working copy; commits only if it succeeds. */
  async function write<T>(mutate: (draft: FleetDataset) => T): Promise<T> {
    return respond((current) => {
      if (current === EMPTY) throw new ApiError('Nothing to update in the empty scenario.', { status: 404, retryable: false });
      const draft = clone(db);
      try {
        const result = mutate(draft);
        db = draft;
        save();
        return result;
      } catch (err) {
        if (err instanceof DomainError) {
          throw new ApiError(err.message, { status: STATUS_FOR[err.code], retryable: false, fieldErrors: err.fieldErrors });
        }
        throw err;
      }
    });
  }

  /** Applies a domain rule as `actor`. */
  const op = <T,>(actor: Actor, rule: (ctx: OpContext) => T) =>
    write((records) => rule({ records, actor, now: new Date(), newId }));

  /**
   * Create with an idempotency key: a repeated key returns the record the
   * first call created instead of creating a duplicate.
   */
  function create<T extends { id: string }>(
    actor: Actor,
    key: string | undefined,
    find: (d: FleetDataset, id: string) => T | undefined,
    rule: (ctx: OpContext) => T,
  ): Promise<T> {
    return write((records) => {
      const previous = key ? created[key] : undefined;
      const existing = previous ? find(records, previous) : undefined;
      if (existing) return existing;
      const record = rule({ records, actor, now: new Date(), newId });
      if (key) created[key] = record.id;
      return record;
    });
  }

  return {
    kind: 'mock',
    reset(nextSeed = createSampleDataset()) {
      db = clone(nextSeed);
      created = {};
      seededAt = Date.now();
      if (persist) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          /* ignore */
        }
        save();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    listVehicles: () => respond((d) => d.vehicles),
    listDrivers: () => respond((d) => d.drivers),
    listClients: () => respond((d) => d.clients),
    listClientUsers: () => respond((d) => d.clientUsers),
    listOrders: () => respond((d) => d.orders),
    listTrips: () => respond((d) => d.trips),
    listAlerts: () => respond((d) => d.alerts),
    listAmendments: () => respond((d) => d.amendments),
    getCompliance: () => respond((d) => d.compliance),
    listActivity: ({ limit } = {}) =>
      respond((d) =>
        [...d.activity]
          .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
          .slice(0, limit ?? d.activity.length),
      ),
    acknowledgeAlert(alertId, by) {
      return write((d) => {
        const alert = d.alerts.find((a) => a.id === alertId);
        if (!alert) throw new ApiError('Alert not found.', { status: 404, retryable: false });
        if (!alert.acknowledgedAt) {
          const now = new Date().toISOString();
          alert.acknowledgedAt = now;
          alert.acknowledgedBy = by.displayName;
          d.activity.push({
            id: newId('ac'),
            type: 'alert_acknowledged',
            message: `Alert acknowledged: ${alert.title}`,
            actorName: by.displayName,
            actorRole: by.role,
            occurredAt: now,
            related: alert.related,
          });
        }
        return alert;
      });
    },
    createClient: (input, actor, o) =>
      create(actor, o?.idempotencyKey, (d, id) => d.clients.find((c) => c.id === id), (ctx) => createClient(ctx, input)),
    updateClient: (id, input, actor) => op(actor, (ctx) => updateClient(ctx, id, input)),
    createOrder: (input, mode, actor, o) =>
      create(actor, o?.idempotencyKey, (d, id) => d.orders.find((x) => x.id === id), (ctx) => createOrder(ctx, input, mode)),
    updateOrder: (id, input, actor, o) => op(actor, (ctx) => updateOrder(ctx, id, input, o)),
    closeOrderShort: (id, input, actor) => op(actor, (ctx) => closeOrderShort(ctx, id, input)),
    requestAmendment: (orderId, input, reason, actor) => op(actor, (ctx) => requestAmendment(ctx, orderId, input, reason)),
    approveAmendment: (id, note, actor) => op(actor, (ctx) => approveAmendment(ctx, id, note)),
    rejectAmendment: (id, reason, actor) => op(actor, (ctx) => rejectAmendment(ctx, id, reason)),
    updateDriverLicence: (id, input, actor) => op(actor, (ctx) => updateDriverLicence(ctx, id, input)),
    updateCompliance: (input, actor) => op(actor, (ctx) => updateCompliance(ctx, input)),
    confirmOrder: (id, actor) => op(actor, (ctx) => confirmOrder(ctx, id)),
    cancelOrder: (id, reason, actor) => op(actor, (ctx) => cancelOrder(ctx, id, reason)),
    createTrip: (input, actor, o) =>
      create(actor, o?.idempotencyKey, (d, id) => d.trips.find((t) => t.id === id), (ctx) => createTrip(ctx, input)),
    updateTripPlan: (id, input, actor) => op(actor, (ctx) => updateTripPlan(ctx, id, input)),
    cancelTrip: (id, reason, actor) => op(actor, (ctx) => cancelTrip(ctx, id, reason)),
    dispatchTrip: (id, input, actor) => op(actor, (ctx) => dispatchTrip(ctx, id, input)),
    setVehicleStatus: (id, status, note, actor) => op(actor, (ctx) => setVehicleStatus(ctx, id, status, note)),
    updateDriver: (id, input, actor) => op(actor, (ctx) => updateDriver(ctx, id, input)),
    performTripAction(tripId, action, actor) {
      return write((d) => applyTripAction(d, tripId, action, actor, new Date(), newId));
    },
  };
}
