import type { PositionSource, VehiclePosition } from '@/domain/types';

/**
 * Abstraction over vehicle position providers.
 *
 * LRI has existing GPS infrastructure, but the provider and API are not yet
 * confirmed. A provider adapter will implement this interface; a simulator
 * will implement it too, and every position it emits carries `source`, so the
 * UI can always distinguish simulated from live data.
 */
export interface TrackingSource {
  readonly kind: PositionSource;
  readonly label: string;
  readonly connected: boolean;
  getLatestPositions(): Promise<Record<string, VehiclePosition>>;
}

/** Stage 1 default: nothing connected, no positions reported. */
export const notConnectedTracking: TrackingSource = {
  kind: 'none',
  label: 'Not connected',
  connected: false,
  getLatestPositions: async () => ({}),
};

export const trackingSource: TrackingSource = notConnectedTracking;
