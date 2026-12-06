import { createSampleDataset, type FleetDataset } from '@/data/sampleData';
import { applyTripAction, WorkflowError, type WorkflowErrorCode } from '@/domain/tripWorkflow';
import { prototypeSettings } from '@/state/prototypeSettings';
import { ApiError } from './errors';
import type { FleetApi } from './FleetApi';

const EMPTY: FleetDataset = {
  vehicles: [],
  drivers: [],
  clients: [],
  orders: [],
  trips: [],
  alerts: [],
  activity: [],
};

const STORAGE_KEY = 'lri-fleet:mock-db:v2';
/** Sample timestamps are relative to "now"; reseed stale demo data. */
const MAX_AGE_MS = 12 * 3_600_000;

const STATUS_FOR: Record<WorkflowErrorCode, number> = {
  not_found: 404,
  forbidden: 403,
  conflict: 409,
  not_allowed: 422,
  invalid: 422,
};

interface StoredDb {
  seededAt: number;
  data: FleetDataset;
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
    if (!parsed?.data?.trips || Date.now() - parsed.seededAt > MAX_AGE_MS) return null;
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
  const stored = persist ? readStored() : null;
  if (stored) {
    db = stored.data;
    seededAt = stored.seededAt;
  } else {
    db = clone(seed ?? createSampleDataset());
  }

  let counter = 0;
  const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;
  const listeners = new Set<() => void>();

  const save = () => {
    if (!persist) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ seededAt, data: db } satisfies StoredDb));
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
        if (err instanceof WorkflowError) {
          throw new ApiError(err.message, { status: STATUS_FOR[err.code], retryable: false });
        }
        throw err;
      }
    });
  }

  return {
    kind: 'mock',
    reset(nextSeed = createSampleDataset()) {
      db = clone(nextSeed);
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
    listOrders: () => respond((d) => d.orders),
    listTrips: () => respond((d) => d.trips),
    listAlerts: () => respond((d) => d.alerts),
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
    performTripAction(tripId, action, actor) {
      return write((d) => applyTripAction(d, tripId, action, actor, new Date(), newId));
    },
  };
}
