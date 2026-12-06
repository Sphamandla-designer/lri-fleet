/**
 * Trip workflow rules, shared by every role and by the data layer.
 *
 * Pure functions only. The mock data source applies them today; a future
 * backend should implement the same rules (and remain the authority).
 */
import { delayReasonLabel } from './labels';
import type {
  ActivityEvent,
  DelayReason,
  OperationalAlert,
  SessionUser,
  Trip,
  TripStatus,
  TransportOrder,
  Vehicle,
  Driver,
} from './types';

export type TripAction =
  | { type: 'start_loading' }
  | { type: 'depart' }
  | { type: 'report_progress'; progress: number }
  | { type: 'report_delay'; reason: DelayReason; minutes: number; note?: string }
  | { type: 'resume' }
  | { type: 'arrive' }
  | { type: 'complete'; receivedBy: string; note?: string };

export type TripActionType = TripAction['type'];

export type Actor = Pick<SessionUser, 'displayName' | 'role' | 'driverId'>;

export const DELAY_MINUTE_OPTIONS = [15, 30, 60, 90, 120, 180] as const;
export const PROGRESS_OPTIONS = [0.25, 0.5, 0.75] as const;
export const NOTE_MAX_LENGTH = 280;

/** Which actions each status permits. */
const ALLOWED: Record<TripStatus, readonly TripActionType[]> = {
  planned: ['start_loading'],
  loading: ['depart', 'report_delay'],
  in_transit: ['arrive', 'report_progress', 'report_delay'],
  delayed: ['resume', 'arrive', 'report_progress', 'report_delay'],
  delivering: ['complete'],
  completed: [],
  cancelled: [],
};

export function allowedActions(trip: Trip): TripActionType[] {
  return ALLOWED[trip.status].filter((a) => {
    // Progress only makes sense once the vehicle is moving.
    if (a === 'report_progress') return Boolean(trip.departedAt) && nextProgressOptions(trip).length > 0;
    // A delay reported before departure must be cleared before arriving.
    if (a === 'arrive') return Boolean(trip.departedAt);
    return true;
  });
}

export function canPerform(trip: Trip, type: TripActionType): boolean {
  return allowedActions(trip).includes(type);
}

/** The main "next step" for a driver, in plain language. */
export interface PrimaryStep {
  type: 'start_loading' | 'depart' | 'resume' | 'arrive' | 'complete';
  label: string;
  confirmTitle: string;
  confirmBody: (trip: Trip) => string;
}

const STEPS: Record<PrimaryStep['type'], PrimaryStep> = {
  start_loading: {
    type: 'start_loading',
    label: 'Start loading',
    confirmTitle: 'Start loading?',
    confirmBody: (t) => `Confirm you have arrived at ${t.origin.name} and loading has started.`,
  },
  depart: {
    type: 'depart',
    label: 'Depart',
    confirmTitle: 'Record departure?',
    confirmBody: (t) => `Confirm the load is secured and you are leaving ${t.origin.name}.`,
  },
  resume: {
    type: 'resume',
    label: 'Delay cleared — continue',
    confirmTitle: 'Clear the delay?',
    confirmBody: (t) =>
      t.departedAt
        ? 'Confirm you are moving again. The revised ETA stays as reported.'
        : 'Confirm the delay at the loading site is over. You can then record departure.',
  },
  arrive: {
    type: 'arrive',
    label: 'Arrived at destination',
    confirmTitle: 'Record arrival?',
    confirmBody: (t) => `Confirm you have arrived at ${t.destination.name} and offloading can start.`,
  },
  complete: {
    type: 'complete',
    label: 'Complete delivery',
    confirmTitle: 'Complete delivery',
    confirmBody: () => 'Record who received the cargo. This closes the trip.',
  },
};

export function primaryStep(trip: Trip): PrimaryStep | null {
  switch (trip.status) {
    case 'planned':
      return STEPS.start_loading;
    case 'loading':
      return STEPS.depart;
    case 'in_transit':
      return STEPS.arrive;
    case 'delayed':
      return STEPS.resume;
    case 'delivering':
      return STEPS.complete;
    default:
      return null;
  }
}

/** Progress checkpoints still ahead of the trip's current progress. */
export function nextProgressOptions(trip: Trip): number[] {
  return PROGRESS_OPTIONS.filter((p) => p > trip.progress + 0.001);
}

/* ------------------------------------------------------------------ */
/* Validation (also used by the forms)                                  */
/* ------------------------------------------------------------------ */

export function validateDelay(input: { reason?: DelayReason; minutes?: number; note?: string }) {
  const errors: Partial<Record<'reason' | 'minutes' | 'note', string>> = {};
  if (!input.reason) errors.reason = 'Choose the reason for the delay.';
  if (!input.minutes || !(DELAY_MINUTE_OPTIONS as readonly number[]).includes(input.minutes)) {
    errors.minutes = 'Choose how long the delay is likely to be.';
  }
  const note = input.note?.trim() ?? '';
  if (input.reason === 'other' && note.length < 3) errors.note = 'Describe the delay so the manager can plan around it.';
  if (note.length > NOTE_MAX_LENGTH) errors.note = `Keep the note under ${NOTE_MAX_LENGTH} characters.`;
  return errors;
}

export function validateDelivery(input: { receivedBy?: string; note?: string }) {
  const errors: Partial<Record<'receivedBy' | 'note', string>> = {};
  const name = input.receivedBy?.trim() ?? '';
  if (!name) errors.receivedBy = 'Enter the name of the person who received the cargo.';
  else if (name.length < 2) errors.receivedBy = 'Enter the receiver’s full name.';
  else if (name.length > 80) errors.receivedBy = 'Keep the name under 80 characters.';
  if ((input.note?.trim().length ?? 0) > NOTE_MAX_LENGTH) errors.note = `Keep the note under ${NOTE_MAX_LENGTH} characters.`;
  return errors;
}

/* ------------------------------------------------------------------ */
/* Applying an action                                                   */
/* ------------------------------------------------------------------ */

export type WorkflowErrorCode = 'not_found' | 'forbidden' | 'not_allowed' | 'invalid' | 'conflict';

export class WorkflowError extends Error {
  readonly code: WorkflowErrorCode;
  constructor(code: WorkflowErrorCode, message: string) {
    super(message);
    this.name = 'WorkflowError';
    this.code = code;
  }
}

export interface WorkflowRecords {
  trips: Trip[];
  orders: TransportOrder[];
  vehicles: Vehicle[];
  drivers: Driver[];
  alerts: OperationalAlert[];
  activity: ActivityEvent[];
}

const DONE_MESSAGE: Record<TripActionType, string> = {
  start_loading: 'Loading started.',
  depart: 'Departure recorded.',
  report_progress: 'Progress update sent.',
  report_delay: 'Delay reported. Your fleet manager has been alerted.',
  resume: 'Delay cleared.',
  arrive: 'Arrival recorded.',
  complete: 'Delivery completed. Trip closed.',
};

/**
 * Validates and applies `action` to the trip, mutating `records` in place
 * (callers pass a working copy). Returns the updated trip.
 */
export function applyTripAction(
  records: WorkflowRecords,
  tripId: string,
  action: TripAction,
  actor: Actor,
  now: Date,
  newId: (prefix: string) => string,
): Trip {
  const trip = records.trips.find((t) => t.id === tripId);
  if (!trip) throw new WorkflowError('not_found', 'This trip no longer exists.');
  if (actor.role !== 'driver' || actor.driverId !== trip.driverId) {
    throw new WorkflowError('forbidden', 'Only the driver assigned to this trip can update it.');
  }
  if (!canPerform(trip, action.type)) {
    throw new WorkflowError(
      'conflict',
      'This trip has changed since you opened it. The latest status is now shown — please check and try again.',
    );
  }

  const at = now.toISOString();
  const vehicle = records.vehicles.find((v) => v.id === trip.vehicleId);
  const driver = records.drivers.find((d) => d.id === trip.driverId);
  const orders = records.orders.filter((o) => trip.orderIds.includes(o.id));
  const route = `${trip.origin.city} to ${trip.destination.city}`;

  const setStatus = (status: TripStatus, note?: string) => {
    trip.status = status;
    trip.statusHistory.push({ status, at, byName: actor.displayName, byRole: actor.role, note });
  };
  const log = (type: ActivityEvent['type'], message: string) => {
    records.activity.push({
      id: newId('ac'),
      type,
      message,
      actorName: actor.displayName,
      actorRole: actor.role,
      occurredAt: at,
      related: { kind: 'trip', id: trip.id },
    });
  };

  switch (action.type) {
    case 'start_loading': {
      const busy = records.trips.some(
        (t) => t.id !== trip.id && t.driverId === trip.driverId && ['loading', 'in_transit', 'delayed', 'delivering'].includes(t.status),
      );
      if (busy) throw new WorkflowError('not_allowed', 'Finish your current trip before starting the next one.');
      if (vehicle && (vehicle.status === 'maintenance' || vehicle.status === 'out_of_service')) {
        throw new WorkflowError('not_allowed', `${vehicle.fleetNumber} is not available for dispatch. Contact your fleet manager.`);
      }
      setStatus('loading');
      if (vehicle) vehicle.status = 'on_trip';
      if (driver) driver.status = 'on_trip';
      orders.forEach((o) => {
        if (o.status === 'scheduled' || o.status === 'pending') o.status = 'in_progress';
      });
      log('trip_loading', `${trip.reference} started loading at ${trip.origin.name}, ${trip.origin.city}`);
      break;
    }
    case 'depart': {
      setStatus('in_transit');
      trip.departedAt = at;
      trip.progress = Math.max(trip.progress, 0.02);
      log('trip_departed', `${trip.reference} departed ${trip.origin.name}, ${trip.origin.city}`);
      break;
    }
    case 'report_progress': {
      if (!nextProgressOptions(trip).includes(action.progress)) {
        throw new WorkflowError('invalid', 'Choose a progress point ahead of the last update.');
      }
      trip.progress = action.progress;
      log('trip_progress', `${trip.reference} reported ${Math.round(action.progress * 100)}% of the way, ${route}`);
      break;
    }
    case 'report_delay': {
      const errors = validateDelay(action);
      if (Object.keys(errors).length) throw new WorkflowError('invalid', Object.values(errors)[0]!);
      const note = action.note?.trim() || undefined;
      const revisedEta = new Date(Date.parse(trip.estimatedArrivalAt) + action.minutes * 60_000);
      trip.estimatedArrivalAt = revisedEta.toISOString();
      trip.delay = { reason: action.reason, minutes: action.minutes, note, reportedAt: at };
      setStatus('delayed', `${delayReasonLabel[action.reason]} · +${action.minutes} min${note ? ` · ${note}` : ''}`);

      const deadline = Math.min(...orders.map((o) => Date.parse(o.requestedDeliveryBy)));
      const late = Number.isFinite(deadline) && revisedEta.getTime() > deadline;
      records.alerts.push({
        id: newId('al'),
        severity: late ? 'critical' : 'warning',
        category: 'trip_delay',
        title: `Trip ${trip.reference} delayed`,
        message:
          `${actor.displayName} reported: ${delayReasonLabel[action.reason].toLowerCase()}, about ${action.minutes} min. ` +
          (late ? 'The revised ETA is after the requested delivery time.' : 'Still within the requested delivery time.') +
          (note ? ` Note: “${note}”` : ''),
        createdAt: at,
        related: { kind: 'trip', id: trip.id },
      });
      log('trip_delayed', `${trip.reference} delayed — ${delayReasonLabel[action.reason].toLowerCase()}, +${action.minutes} min`);
      break;
    }
    case 'resume': {
      trip.delay = undefined;
      setStatus(trip.departedAt ? 'in_transit' : 'loading', 'Delay cleared');
      log('trip_resumed', `${trip.reference} moving again, ${route}`);
      break;
    }
    case 'arrive': {
      trip.delay = undefined;
      setStatus('delivering');
      trip.arrivedAt = at;
      trip.progress = 1;
      log('trip_arrived', `${trip.reference} arrived at ${trip.destination.name}, ${trip.destination.city}`);
      break;
    }
    case 'complete': {
      const errors = validateDelivery(action);
      if (Object.keys(errors).length) throw new WorkflowError('invalid', Object.values(errors)[0]!);
      const receivedBy = action.receivedBy.trim();
      setStatus('completed', `Received by ${receivedBy}`);
      trip.delivery = { receivedBy, note: action.note?.trim() || undefined, confirmedAt: at };
      trip.progress = 1;
      orders.forEach((o) => (o.status = 'delivered'));
      if (vehicle?.status === 'on_trip') vehicle.status = 'available';
      if (driver?.status === 'on_trip') driver.status = 'available';
      log('trip_completed', `${trip.reference} delivered at ${trip.destination.name} — received by ${receivedBy}`);
      break;
    }
  }

  trip.lastStatusUpdateAt = at;
  return trip;
}

export function describeActionDone(type: TripActionType): string {
  return DONE_MESSAGE[type];
}
