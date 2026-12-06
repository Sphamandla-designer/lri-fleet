import { createSampleDataset, type FleetDataset } from '@/data/sampleData';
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

const clone = <T,>(value: T): T => structuredClone(value);

/**
 * In-memory FleetApi backed by fictional sample data.
 * Simulates latency and honours the prototype scenario (normal / empty / error).
 */
export interface MockFleetApi extends FleetApi {
  /** Restores the seed data. Used by tests and prototype tooling. */
  reset(seed?: FleetDataset): void;
}

export function createMockFleetApi(initialSeed: FleetDataset = createSampleDataset()): MockFleetApi {
  let db = clone(initialSeed);
  let idCounter = 0;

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

  return {
    kind: 'mock',
    reset(seed = createSampleDataset()) {
      db = clone(seed);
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
    async acknowledgeAlert(alertId, by) {
      return respond((d) => {
        const alert = d.alerts.find((a) => a.id === alertId);
        if (!alert) throw new ApiError('Alert not found.', { status: 404, retryable: false });
        if (!alert.acknowledgedAt) {
          const now = new Date().toISOString();
          alert.acknowledgedAt = now;
          alert.acknowledgedBy = by.displayName;
          d.activity.push({
            id: `ac-local-${++idCounter}`,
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
  };
}
