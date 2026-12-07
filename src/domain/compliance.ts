import type { Tone } from './labels';
import type { LicenceCode, VehicleType } from './types';

const DAY = 86_400_000;

/** Expiry state for licences, permits and licence discs. */
export function expiryStatus(iso: string, now: Date, warnDays = 30): { tone: Tone; label: string; days: number } {
  const days = Math.floor((Date.parse(iso) - now.getTime()) / DAY);
  if (days < 0) return { tone: 'critical', label: 'Expired', days };
  if (days <= warnDays) return { tone: 'warning', label: `Expires in ${days} day${days === 1 ? '' : 's'}`, days };
  return { tone: 'success', label: 'Valid', days };
}

/**
 * Licence codes accepted per vehicle type.
 *  - "ok": the code covers the vehicle type.
 *  - "check": the code covers it only below a mass limit that the vehicle
 *    record doesn't hold (GVM / GCM), so a manager must confirm.
 *
 * PRODUCT-OWNER CONFIRMATION NEEDED: this matrix reflects general South African
 * licence categories and should be confirmed against LRI's compliance policy.
 */
export const LICENCE_RULES: Record<VehicleType, Partial<Record<LicenceCode, 'ok' | 'check'>>> = {
  truck_tractor: { EC: 'ok', EC1: 'check' },
  rigid_truck: { C: 'ok', EC: 'ok', C1: 'check', EC1: 'check' },
  light_delivery: { B: 'ok', C1: 'ok', C: 'ok', EC1: 'ok', EC: 'ok' },
};

/** Whether a vehicle type needs a professional driving permit (PrDP-G for goods). */
export const requiresPrdp = (type: VehicleType) => type !== 'light_delivery';
