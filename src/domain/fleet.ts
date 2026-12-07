/** Vehicle and driver register rules (manager). */
import { DomainError } from './errors';
import { UNDER_WAY_STATUSES } from './tripWorkflow';
import { logActivity, raiseAlert, type OpContext } from './records';
import type { Driver, DriverStatus, Vehicle } from './types';
import { checkEmail, checkMaxLength, checkPhone, trimOrUndefined, type FieldErrors } from './validation';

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
