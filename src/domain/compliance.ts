import type { Tone } from './labels';

const DAY = 86_400_000;

/** Expiry state for licences, permits and licence discs. */
export function expiryStatus(iso: string, now: Date, warnDays = 30): { tone: Tone; label: string; days: number } {
  const days = Math.floor((Date.parse(iso) - now.getTime()) / DAY);
  if (days < 0) return { tone: 'critical', label: 'Expired', days };
  if (days <= warnDays) return { tone: 'warning', label: `Expires in ${days} day${days === 1 ? '' : 's'}`, days };
  return { tone: 'success', label: 'Valid', days };
}
