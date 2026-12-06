import type { FleetApi } from './FleetApi';
import { createMockFleetApi } from './mockFleetApi';

/**
 * Selects the data source. Only "mock" exists in Stage 1.
 * A future `createHttpFleetApi(import.meta.env.VITE_API_BASE_URL)` plugs in here.
 */
function createFleetApi(): FleetApi {
  const source = import.meta.env.VITE_DATA_SOURCE ?? 'mock';
  if (source !== 'mock') {
    console.warn(`[LRI Fleet] Data source "${source}" is not implemented yet; using mock data.`);
  }
  return createMockFleetApi();
}

export const fleetApi: FleetApi = createFleetApi();

/** Test/prototype hook: restore sample data when the mock source is active. */
export function resetMockData() {
  if ('reset' in fleetApi && typeof fleetApi.reset === 'function') fleetApi.reset();
}
export type { FleetApi } from './FleetApi';
export { ApiError, describeError } from './errors';
