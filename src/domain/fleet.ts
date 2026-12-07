/** Vehicle and driver register rules (manager). */
import { driverEligibility } from './eligibility';
import { DomainError } from './errors';
import { licenceCodeLabel } from './labels';
import { UNDER_WAY_STATUSES } from './tripWorkflow';
import { logActivity, raiseAlert, type OpContext } from './records';
import type { Driver, DriverStatus, FieldChange, LicenceCode, PrdpCategory, Vehicle } from './types';
import { checkEmail, checkMaxLength, checkPhone, isBlank, trimOrUndefined, type FieldErrors } from './validation';

/** Statuses a manager sets; "on trip" is set by the trip workflow. */
export type ManagedVehicleStatus = 'available' | 'maintenance' | 'out_of_service';
export type ManagedDriverStatus = Exclude<DriverStatus, 'on_trip'>;

function requireManager(ctx: OpContext) {
  if (ctx.actor.role !== 'manager') throw new DomainError('forbidden', 'Only fleet managers can change the fleet register.');
}

const UPCOMING = ['dispatched', 'accepted'] as const;

export function setVehicleStatus(ctx: OpContext, vehicleId: string, status: ManagedVehicleStatus, note?: string): Vehicle {
  requireManager(ctx);
  const vehicle = ctx.records.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) throw new DomainError('not_found', 'This vehicle no longer exists.');
  const trimmed = note?.trim() ?? '';
  if (status !== 'available' && trimmed.length < 3) {
    throw new DomainError('invalid', 'Say why the vehicle is unavailable.', { note: 'Say why the vehicle is unavailable.' });
  }
  if (trimmed.length > 200) throw new DomainError('invalid', 'Keep the note under 200 characters.', { note: 'Keep the note under 200 characters.' });
  const active = ctx.records.trips.find((t) => t.vehicleId === vehicleId && UNDER_WAY_STATUSES.includes(t.status));
  if (active) {
    throw new DomainError('not_allowed', `${vehicle.fleetNumber} is on ${active.reference}. Change its status after the trip ends.`);
  }
  vehicle.status = status;
  vehicle.statusNote = status === 'available' ? undefined : trimmed;
  if (status !== 'available') {
    const affected = ctx.records.trips.filter((t) => t.vehicleId === vehicleId && (UPCOMING as readonly string[]).includes(t.status));
    if (affected.length) {
      raiseAlert(ctx, {
        severity: 'critical',
        category: 'vehicle_maintenance',
        title: `${vehicle.fleetNumber} unavailable — trips affected`,
        message: `${affected.map((t) => t.reference).join(', ')} ${affected.length > 1 ? 'are' : 'is'} dispatched with this vehicle. Cancel and re-plan.`,
        related: { kind: 'vehicle', id: vehicle.id },
      });
    }
  }
  logActivity(
    ctx,
    'vehicle_status_changed',
    `${vehicle.fleetNumber} set to ${status.replace(/_/g, ' ')}${trimmed && status !== 'available' ? ` — ${trimmed}` : ''}`,
    { kind: 'vehicle', id: vehicle.id },
  );
  return vehicle;
}

export interface DriverUpdateInput {
  phone: string;
  email?: string;
  status: ManagedDriverStatus;
  /** Default vehicle; '' clears it. */
  assignedVehicleId?: string;
}

export function validateDriverUpdate(input: DriverUpdateInput): FieldErrors {
  const errors: FieldErrors = {};
  checkPhone(errors, 'phone', input.phone);
  checkEmail(errors, 'email', input.email);
  checkMaxLength(errors, 'email', input.email, 120);
  return errors;
}

export function updateDriver(ctx: OpContext, driverId: string, input: DriverUpdateInput): Driver {
  requireManager(ctx);
  const driver = ctx.records.drivers.find((d) => d.id === driverId);
  if (!driver) throw new DomainError('not_found', 'This driver no longer exists.');
  const errors = validateDriverUpdate(input);
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some driver details need attention.', errors);

  const onTrip = ctx.records.trips.some((t) => t.driverId === driverId && UNDER_WAY_STATUSES.includes(t.status));
  // While on a trip, availability is owned by the trip workflow.
  if (!onTrip) driver.status = input.status;
  driver.phone = input.phone.trim();
  driver.email = trimOrUndefined(input.email);

  const vehicleId = input.assignedVehicleId || undefined;
  if (vehicleId !== driver.assignedVehicleId) {
    if (vehicleId && !ctx.records.vehicles.some((v) => v.id === vehicleId)) {
      throw new DomainError('invalid', 'That vehicle no longer exists.', { assignedVehicleId: 'That vehicle no longer exists.' });
    }
    // Keep the default pairing two-way and one-to-one.
    ctx.records.vehicles.forEach((v) => {
      if (v.assignedDriverId === driver.id) v.assignedDriverId = undefined;
    });
    if (vehicleId) {
      ctx.records.drivers.forEach((d) => {
        if (d.assignedVehicleId === vehicleId) d.assignedVehicleId = undefined;
      });
      ctx.records.vehicles.find((v) => v.id === vehicleId)!.assignedDriverId = driver.id;
    }
    driver.assignedVehicleId = vehicleId;
  }
  logActivity(ctx, 'driver_updated', `${driver.firstName} ${driver.lastName}’s record updated`, { kind: 'driver', id: driver.id });
  return driver;
}

/* ------------------------------------------------------------------ */
/* Driver licence and PrDP                                              */
/* ------------------------------------------------------------------ */

export interface DriverLicenceInput {
  licenceNumber: string;
  licenceCode: LicenceCode | '';
  /** ISO date-time. */
  licenceExpiry: string;
  hasPrdp: boolean;
  pdpNumber?: string;
  pdpCategories: PrdpCategory[];
  pdpExpiry?: string;
  /** Why the details changed / what they were checked against. */
  note: string;
}

export const PRDP_CATEGORY_LABEL: Record<PrdpCategory, string> = {
  G: 'G — goods',
  P: 'P — passengers',
  D: 'D — dangerous goods',
};

/**
 * Who may change licence and PrDP details. Today: any fleet manager.
 * PRODUCT-OWNER CONFIRMATION NEEDED: LRI may want this limited to named roles.
 */
export const canEditDriverCompliance = (actor: { role: string }) => actor.role === 'manager';

const CODES: readonly LicenceCode[] = ['B', 'C1', 'C', 'EC1', 'EC'];
const DOC_NUMBER = /^[A-Z0-9]{6,20}$/;
const EARLIEST = Date.parse('1990-01-01T00:00:00Z');
const normaliseNumber = (v: string | undefined) => (v ?? '').replace(/[\s-]/g, '').toUpperCase();

export function validateDriverLicence(input: DriverLicenceInput): FieldErrors {
  const errors: FieldErrors = {};
  const number = normaliseNumber(input.licenceNumber);
  if (!number) errors.licenceNumber = 'Enter the licence number.';
  else if (!DOC_NUMBER.test(number)) errors.licenceNumber = 'Use 6–20 letters and digits, as printed on the licence card.';
  if (!input.licenceCode || !CODES.includes(input.licenceCode)) errors.licenceCode = 'Choose the licence code.';
  const exp = Date.parse(input.licenceExpiry);
  if (!input.licenceExpiry || Number.isNaN(exp)) errors.licenceExpiry = 'Enter the licence expiry date.';
  else if (exp < EARLIEST) errors.licenceExpiry = 'Check the expiry date.';
  if (input.hasPrdp) {
    const pdp = input.pdpExpiry ? Date.parse(input.pdpExpiry) : NaN;
    if (Number.isNaN(pdp)) errors.pdpExpiry = 'Enter the PrDP expiry date.';
    else if (pdp < EARLIEST) errors.pdpExpiry = 'Check the expiry date.';
    if (!input.pdpCategories.length) errors.pdpCategories = 'Choose at least one PrDP category.';
    const pn = normaliseNumber(input.pdpNumber);
    if (pn && !DOC_NUMBER.test(pn)) errors.pdpNumber = 'Use 6–20 letters and digits.';
  }
  if (isBlank(input.note)) errors.note = 'Say what changed or what the details were checked against.';
  checkMaxLength(errors, 'note', input.note, 200);
  return errors;
}

const dateText = (iso: string | undefined) =>
  iso && !Number.isNaN(Date.parse(iso)) ? new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)) : 'Not set';

/** Changes a driver's licence and PrDP details. Previous values are kept in the driver's change history. */
export function updateDriverLicence(ctx: OpContext, driverId: string, input: DriverLicenceInput): Driver {
  if (!canEditDriverCompliance(ctx.actor)) throw new DomainError('forbidden', 'You aren’t authorised to change licence or PrDP details.');
  const driver = ctx.records.drivers.find((d) => d.id === driverId);
  if (!driver) throw new DomainError('not_found', 'This driver no longer exists.');
  const errors = validateDriverLicence(input);
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some licence details need attention.', errors);

  const next = {
    licenceNumber: normaliseNumber(input.licenceNumber),
    licenceCode: input.licenceCode as LicenceCode,
    licenceExpiry: new Date(input.licenceExpiry).toISOString(),
    pdpExpiry: input.hasPrdp ? new Date(input.pdpExpiry!).toISOString() : undefined,
    pdpNumber: input.hasPrdp ? normaliseNumber(input.pdpNumber) || undefined : undefined,
    pdpCategories: input.hasPrdp ? [...new Set(input.pdpCategories)].sort() : undefined,
  };
  const cats = (c: PrdpCategory[] | undefined) => (c?.length ? c.join(', ') : 'Not set');
  const rows: [string, string, string, string][] = [
    ['licenceNumber', 'Licence number', driver.licenceNumber ?? 'Not set', next.licenceNumber],
    ['licenceCode', 'Licence code', licenceCodeLabel[driver.licenceCode], licenceCodeLabel[next.licenceCode]],
    ['licenceExpiry', 'Licence expiry', dateText(driver.licenceExpiry), dateText(next.licenceExpiry)],
    ['pdp', 'PrDP held', driver.pdpExpiry ? 'Yes' : 'No', next.pdpExpiry ? 'Yes' : 'No'],
    ['pdpNumber', 'PrDP number', driver.pdpNumber ?? 'Not set', next.pdpNumber ?? 'Not set'],
    ['pdpCategories', 'PrDP categories', cats(driver.pdpCategories), cats(next.pdpCategories)],
    ['pdpExpiry', 'PrDP expiry', dateText(driver.pdpExpiry), dateText(next.pdpExpiry)],
  ];
  const changes: FieldChange[] = rows.filter(([, , a, b]) => a !== b).map(([field, label, from, to]) => ({ field, label, from, to }));
  if (!changes.length) throw new DomainError('invalid', 'Nothing has changed.');

  Object.assign(driver, next);
  const note = input.note.trim();
  driver.changeHistory = [...(driver.changeHistory ?? []), { at: ctx.now.toISOString(), by: { name: ctx.actor.displayName, role: ctx.actor.role }, changes, note }];
  const name = `${driver.firstName} ${driver.lastName}`;
  logActivity(ctx, 'driver_licence_updated', `${name}’s licence / PrDP details updated`, { kind: 'driver', id: driver.id }, [
    ...changes.map((c) => `${c.label}: ${c.from} → ${c.to}`),
    `Note: ${note}`,
  ]);

  // Trips already dispatched to this driver are re-checked against the new details.
  const upcoming = ctx.records.trips.filter((t) => t.driverId === driver.id && (UPCOMING as readonly string[]).includes(t.status));
  const affected = upcoming.filter((t) => !driverEligibility(ctx.records, t, driver.id, t.vehicleId, ctx.now).eligible);
  if (affected.length) {
    raiseAlert(ctx, {
      severity: 'critical',
      category: 'compliance',
      title: `${name} no longer eligible for dispatched trips`,
      message: `After the licence / PrDP update, ${affected.map((t) => t.reference).join(', ')} ${affected.length > 1 ? 'fail' : 'fails'} the driver checks. Cancel and re-plan.`,
      related: { kind: 'driver', id: driver.id },
    });
  }
  return driver;
}
