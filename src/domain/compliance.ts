/**
 * Compliance settings: licence/vehicle compatibility, PrDP requirement and
 * expiry warning thresholds.
 *
 * These are DATA, not code. The defaults below follow general South African
 * licence categories and are NOT confirmed against LRI's fleet or regulatory
 * requirements. A manager can change them on the Compliance rules screen; a
 * backend would serve them per organisation.
 */
import { DomainError } from './errors';
import { licenceCodeLabel, vehicleTypeLabel } from './labels';
import { logActivity, type OpContext } from './records';
import type { ActorRef, LicenceCode, VehicleType } from './types';
import type { FieldErrors } from './validation';
import type { Tone } from './labels';

const DAY = 86_400_000;

/** ok: allowed · check: allowed, but a manager must confirm (e.g. a mass limit not on record) · absent: not allowed */
export type LicenceRule = 'ok' | 'check';

export interface ComplianceSettings {
  licenceRules: Record<VehicleType, Partial<Record<LicenceCode, LicenceRule>>>;
  prdpRequired: Record<VehicleType, boolean>;
  /** Warn at dispatch when the licence disc expires within this many days after the trip. Expiry before trip end always blocks. */
  discWarningDays: number;
  /** Warn when a driving licence or PrDP expires within this many days after the trip. */
  documentWarningDays: number;
  /** False until LRI confirms the rules against its own policy. */
  confirmedByLri: boolean;
  updatedAt?: string;
  updatedBy?: ActorRef;
}

export const VEHICLE_TYPES: readonly VehicleType[] = ['truck_tractor', 'rigid_truck', 'light_delivery'];
export const LICENCE_CODES: readonly LicenceCode[] = ['B', 'C1', 'C', 'EC1', 'EC'];

/** Unconfirmed defaults. PRODUCT-OWNER CONFIRMATION NEEDED. */
export const DEFAULT_COMPLIANCE: ComplianceSettings = {
  licenceRules: {
    truck_tractor: { EC: 'ok', EC1: 'check' },
    rigid_truck: { C: 'ok', EC: 'ok', C1: 'check', EC1: 'check' },
    light_delivery: { B: 'ok', C1: 'ok', C: 'ok', EC1: 'ok', EC: 'ok' },
  },
  prdpRequired: { truck_tractor: true, rigid_truck: true, light_delivery: false },
  discWarningDays: 14,
  documentWarningDays: 30,
  confirmedByLri: false,
};

/** Settings from the records, falling back to the defaults. */
export const complianceOf = (records: { compliance?: ComplianceSettings }): ComplianceSettings => records.compliance ?? DEFAULT_COMPLIANCE;

/** Expiry state for licences, permits and licence discs. */
export function expiryStatus(iso: string, now: Date, warnDays = 30): { tone: Tone; label: string; days: number } {
  const days = Math.floor((Date.parse(iso) - now.getTime()) / DAY);
  if (days < 0) return { tone: 'critical', label: 'Expired', days };
  if (days <= warnDays) return { tone: 'warning', label: `Expires in ${days} day${days === 1 ? '' : 's'}`, days };
  return { tone: 'success', label: 'Valid', days };
}

export function validateCompliance(input: ComplianceSettings): FieldErrors {
  const errors: FieldErrors = {};
  const days = (key: 'discWarningDays' | 'documentWarningDays', max: number) => {
    const v = input[key];
    if (!Number.isInteger(v) || v < 0 || v > max) errors[key] = `Enter a whole number of days from 0 to ${max}.`;
  };
  days('discWarningDays', 90);
  days('documentWarningDays', 180);
  for (const t of VEHICLE_TYPES) {
    if (!LICENCE_CODES.some((c) => input.licenceRules[t]?.[c])) {
      errors[`licenceRules.${t}`] = `Allow at least one licence code for ${vehicleTypeLabel[t].toLowerCase()}s.`;
    }
  }
  return errors;
}

const ruleText = (r: LicenceRule | undefined) => (r === 'ok' ? 'Allowed' : r === 'check' ? 'Allowed — confirm' : 'Not allowed');

export function updateCompliance(ctx: OpContext, input: ComplianceSettings): ComplianceSettings {
  if (ctx.actor.role !== 'manager') throw new DomainError('forbidden', 'Only fleet managers can change compliance rules.');
  const errors = validateCompliance(input);
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some rules need attention.', errors);
  const before = complianceOf(ctx.records);
  const details: string[] = [];
  for (const t of VEHICLE_TYPES) {
    for (const c of LICENCE_CODES) {
      const a = before.licenceRules[t]?.[c];
      const b = input.licenceRules[t]?.[c];
      if (a !== b) details.push(`${vehicleTypeLabel[t]} · ${licenceCodeLabel[c]}: ${ruleText(a)} → ${ruleText(b)}`);
    }
    if (before.prdpRequired[t] !== input.prdpRequired[t]) {
      details.push(`${vehicleTypeLabel[t]} PrDP: ${before.prdpRequired[t] ? 'Required' : 'Not required'} → ${input.prdpRequired[t] ? 'Required' : 'Not required'}`);
    }
  }
  if (before.discWarningDays !== input.discWarningDays) details.push(`Licence disc warning: ${before.discWarningDays} → ${input.discWarningDays} days`);
  if (before.documentWarningDays !== input.documentWarningDays) details.push(`Licence/PrDP warning: ${before.documentWarningDays} → ${input.documentWarningDays} days`);
  if (before.confirmedByLri !== input.confirmedByLri) details.push(`Confirmed by LRI: ${before.confirmedByLri ? 'Yes' : 'No'} → ${input.confirmedByLri ? 'Yes' : 'No'}`);
  if (!details.length) throw new DomainError('invalid', 'Nothing has changed.');

  const next: ComplianceSettings = {
    licenceRules: Object.fromEntries(VEHICLE_TYPES.map((t) => [t, { ...input.licenceRules[t] }])) as ComplianceSettings['licenceRules'],
    prdpRequired: { ...input.prdpRequired },
    discWarningDays: input.discWarningDays,
    documentWarningDays: input.documentWarningDays,
    confirmedByLri: input.confirmedByLri,
    updatedAt: ctx.now.toISOString(),
    updatedBy: { name: ctx.actor.displayName, role: ctx.actor.role },
  };
  ctx.records.compliance = next;
  logActivity(ctx, 'compliance_rules_updated', 'Compliance rules updated', undefined, details);
  return next;
}
