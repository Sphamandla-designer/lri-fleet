/**
 * One-off confirmation shown at the top of the page, so a success message
 * survives the screen change it causes (e.g. a completed trip leaving "Today",
 * or returning to a list after saving).
 */
import { useSyncExternalStore } from 'react';

export interface Flash {
  id: number;
  message: string;
  tone: 'success' | 'info';
}

let current: Flash | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const flash = {
  show(message: string, tone: Flash['tone'] = 'success') {
    current = { id: ++seq, message, tone };
    emit();
  },
  clear() {
    if (!current) return;
    current = null;
    emit();
  },
};

export function useFlash(): Flash | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
