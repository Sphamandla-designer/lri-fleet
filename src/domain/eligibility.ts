/**
 * Can this vehicle / driver take this trip?
 *
 * blockers  → assignment is refused.
 * warnings  → missing or borderline data; the manager must acknowledge them
 *             before dispatch. Missing data is never treated as "fine".
 */
import { complianceOf } from './compliance';
import { handlingLabel, licenceCodeLabel, vehicleTypeLabel } from './labels';
import type { FleetRecords } from './records';
import type { HandlingRequirement, Trip } from './types';

export interface Eligibility {
  eligible: boolean;
  blockers: string[];
  warnings: string[];
}

/** Statuses in which a trip holds its vehicle and driver. */
const COMMITTED: readonly Trip['status'][] = ['planned', 'dispatched', 'accepted', 'loading', 'in_transit', 'delayed', 'delivering'];
const UNDER_WAY: readonly Trip['status'][] = ['loading', 'in_transit', 'delayed', 'delivering'];

/** Handling needs the vehicle record can't confirm today. */
const NEEDS_VEHICLE_FEATURE: readonly HandlingRequirement[] = ['temperature_controlled', 'hazardous', 'tail_lift'];

/** A trip's time window. Trips under way hold resources at least until now. */
export function tripWindow(trip: Trip, now: Date): [number, number] {
  const start = Date.parse(trip.plannedDepartureAt);
  const end = Date.parse(trip.estimatedArrivalAt);
  return [start, UNDER_WAY.includes(trip.status) ? Math.max(end, now.getTime()) : end];
}

const overlaps = (a: [number, number], b: [number, number]) => a[0] < b[1] && b[0] < a[1];

function conflicts(records: FleetRecords, trip: Trip, now: Date, key: 'vehicleId' | 'driverId', id: string): Trip[] {
  const window = tripWindow(trip, now);
  return records.trips.filter(
    (t) => t.id !== trip.id && t[key] === id && COMMITTED.includes(t.status) && t.status !== 'planned' && overlaps(window, tripWindow(t, now)),
  );
}

const fmt = (iso: string) =>
  new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));

export function vehicleEligibility(records: FleetRecords, trip: Trip, vehicleId: string, now: Date): Eligibility {
  const blockers: string[] = [];
  const warnings: string[] = [];
  const vehicle = records.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return { eligible: false, blockers: ['Vehicle not found.'], warnings };
  const [, end] = tripWindow(trip, now);
  const rules = complianceOf(records);

  if (vehicle.status === 'maintenance') blockers.push(`In maintenance${vehicle.statusNote ? `: ${vehicle.statusNote}` : ''}.`);
  if (vehicle.status === 'out_of_service') blockers.push(`Out of service${vehicle.statusNote ? `: ${vehicle.statusNote}` : ''}.`);

  const disc = Date.parse(vehicle.licenceDiscExpiry);
  if (disc < now.getTime()) blockers.push('Licence disc has expired.');
  else if (disc < end) blockers.push(`Licence disc expires ${fmt(vehicle.licenceDiscExpiry)}, before this trip ends.`);
  else if (disc - end < rules.discWarningDays * 86_400_000) warnings.push(`Licence disc expires soon (${fmt(vehicle.licenceDiscExpiry)}).`);

  for (const t of conflicts(records, trip, now, 'vehicleId', vehicle.id)) {
    blockers.push(`Committed to ${t.reference} (${fmt(t.plannedDepartureAt)} – ${fmt(t.estimatedArrivalAt)}).`);
  }

  // Capacity: only checked when every number is known.
  const openStops = trip.stops.filter((s) => s.status !== 'cancelled');
  const missingWeight = openStops.filter((s) => s.weightKg === undefined);
  const knownWeight = openStops.reduce((sum, s) => sum + (s.weightKg ?? 0), 0);
  if (vehicle.payloadCapacityKg === undefined) {
    warnings.push('Payload capacity is not recorded for this vehicle, so the load can’t be checked.');
  } else if (missingWeight.length) {
    const refs = [...new Set(missingWeight.map((s) => records.orders.find((o) => o.id === s.orderId)?.reference ?? 'an order'))];
    warnings.push(`Weight not provided for ${refs.join(', ')}, so capacity can’t be fully checked.`);
    if (knownWeight > vehicle.payloadCapacityKg) blockers.push(`Known weight alone (${knownWeight.toLocaleString('en-ZA')} kg) exceeds payload (${vehicle.payloadCapacityKg.toLocaleString('en-ZA')} kg).`);
  } else if (knownWeight > vehicle.payloadCapacityKg) {
    blockers.push(`Load of ${knownWeight.toLocaleString('en-ZA')} kg exceeds payload capacity of ${vehicle.payloadCapacityKg.toLocaleString('en-ZA')} kg.`);
  }

  const handling = new Set(
    openStops.flatMap((s) => records.orders.find((o) => o.id === s.orderId)?.cargo.handling ?? []),
  );
  for (const h of NEEDS_VEHICLE_FEATURE) {
    if (handling.has(h)) warnings.push(`Cargo needs “${handlingLabel[h]}”. Vehicle suitability isn’t recorded — confirm before dispatch.`);
  }

  return { eligible: blockers.length === 0, blockers, warnings };
}

export function driverEligibility(
  records: FleetRecords,
  trip: Trip,
  driverId: string,
  vehicleId: string | undefined,
  now: Date,
): Eligibility {
  const blockers: string[] = [];
  const warnings: string[] = [];
  const driver = records.drivers.find((d) => d.id === driverId);
  if (!driver) return { eligible: false, blockers: ['Driver not found.'], warnings };
  const vehicle = vehicleId ? records.vehicles.find((v) => v.id === vehicleId) : undefined;
  const [, end] = tripWindow(trip, now);
  const rules = complianceOf(records);
  const warnMs = rules.documentWarningDays * 86_400_000;

  if (driver.status === 'on_leave') blockers.push('On leave.');
  if (driver.status === 'off_duty') warnings.push('Currently off duty — confirm they are available for this trip.');

  const licence = Date.parse(driver.licenceExpiry);
  if (licence < end) blockers.push(licence < now.getTime() ? 'Driving licence has expired.' : `Driving licence expires ${fmt(driver.licenceExpiry)}, before this trip ends.`);
  else if (licence - end < warnMs) warnings.push(`Driving licence expires soon (${fmt(driver.licenceExpiry)}).`);

  if (vehicle) {
    const rule = rules.licenceRules[vehicle.type]?.[driver.licenceCode];
    if (!rule) blockers.push(`${licenceCodeLabel[driver.licenceCode]} isn’t allowed for a ${vehicleTypeLabel[vehicle.type].toLowerCase()} under the current compliance rules.`);
    else if (rule === 'check') {
      warnings.push(`${licenceCodeLabel[driver.licenceCode]} is allowed for a ${vehicleTypeLabel[vehicle.type].toLowerCase()} only with a manager’s confirmation (e.g. a mass limit that isn’t on record).`);
    }
    if (rules.prdpRequired[vehicle.type]) {
      if (!driver.pdpExpiry) blockers.push('No professional driving permit (PrDP) on record.');
      else if (Date.parse(driver.pdpExpiry) < end) {
        blockers.push(Date.parse(driver.pdpExpiry) < now.getTime() ? 'PrDP has expired.' : `PrDP expires ${fmt(driver.pdpExpiry)}, before this trip ends.`);
      } else if (Date.parse(driver.pdpExpiry) - end < warnMs) warnings.push(`PrDP expires soon (${fmt(driver.pdpExpiry)}).`);
    }
  }

  for (const t of conflicts(records, trip, now, 'driverId', driver.id)) {
    blockers.push(`Committed to ${t.reference} (${fmt(t.plannedDepartureAt)} – ${fmt(t.estimatedArrivalAt)}).`);
  }

  return { eligible: blockers.length === 0, blockers, warnings };
}
