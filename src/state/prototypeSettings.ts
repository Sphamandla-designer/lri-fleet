/**
 * Prototype-only controls, used to review loading, empty and error states.
 * Not part of the product; removed or hidden once a real backend exists.
 */
import { useSyncExternalStore } from 'react';

export type DataScenario = 'normal' | 'empty' | 'error';

export interface PrototypeSettings {
  scenario: DataScenario;
  /** Simulated network latency for the mock data source, in ms. */
  latencyMs: number;
}

const STORAGE_KEY = 'lri-fleet:prototype-settings';
const DEFAULTS: PrototypeSettings = { scenario: 'normal', latencyMs: 450 };

function read(): PrototypeSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<PrototypeSettings>;
    return {
      scenario: ['normal', 'empty', 'error'].includes(parsed.scenario as string)
        ? (parsed.scenario as DataScenario)
        : DEFAULTS.scenario,
      latencyMs:
        typeof parsed.latencyMs === 'number' && parsed.latencyMs >= 0 && parsed.latencyMs <= 5000
          ? parsed.latencyMs
          : DEFAULTS.latencyMs,
    };
  } catch {
    return DEFAULTS;
  }
}

let current: PrototypeSettings = read();
const listeners = new Set<() => void>();

export const prototypeSettings = {
  get: () => current,
  set(patch: Partial<PrototypeSettings>) {
    current = { ...current, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch {
      /* storage unavailable — keep in memory */
    }
    listeners.forEach((l) => l());
  },
  reset() {
    this.set(DEFAULTS);
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function usePrototypeSettings(): PrototypeSettings {
  return useSyncExternalStore(prototypeSettings.subscribe, prototypeSettings.get, prototypeSettings.get);
}
