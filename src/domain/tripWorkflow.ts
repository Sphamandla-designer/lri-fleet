/**
 * Driver-side trip workflow rules.
 *
 * Pure functions only. The mock data source applies them today; a future
 * backend should implement the same rules (and remain the authority).
 *
 * A trip makes one or more delivery stops. Each stop is delivered (fully or
 * with exceptions) or fails on its own; the trip completes when no stop is
 * left open. Order status is re-derived from the stops after every change.
 */
import { DomainError } from './errors';
import { delayReasonLabel, failedReasonLabel } from './labels';
import { syncOrdersForTrip } from './orders';
import { logActivity, raiseAlert, type Actor, type FleetRecords, type OpContext } from './records';
import type {
  DelayReason,
  DeliveryOutcome,
  EvidenceRef,
  FailedDeliveryReason,
  Trip,
  TripStatus,
  TripStop,
} from './types';

export type { Actor } from './records';

export interface StopDeliveryInput {
  outcome: DeliveryOutcome;
  receivedBy?: string;
  quantityDelivered: number;
  failureReason?: FailedDeliveryReason;
  notes?: string;
}

export type TripAction =
  | { type: 'accept' }
  | { type: 'start_loading' }
  | { type: 'depart' }
  | { type: 'report_progress'; progress: number }
  | { type: 'report_delay'; reason: DelayReason; minutes: number; note?: string }
  | { type: 'resume' }
  | { type: 'arrive' }
  | ({ type: 'complete_stop' } & StopDeliveryInput);

export type TripActionType = TripAction['type'];

export const DELAY_MINUTE_OPTIONS = [15, 30, 60, 90, 120, 180] as const;
export const PROGRESS_OPTIONS = [0.25, 0.5, 0.75] as const;
export const NOTE_MAX_LENGTH = 280;

/** Trips under way: the vehicle and driver are committed right now. */
export const UNDER_WAY_STATUSES: readonly TripStatus[] = ['loading', 'in_transit', 'delayed', 'delivering'];

/** Which actions each status permits. */
const ALLOWED: Record<TripStatus, readonly TripActionType[]> = {
  planned: [],
  dispatched: ['accept'],
  accepted: ['start_loading'],
  loading: ['depart', 'report_delay'],
  in_transit: ['arrive', 'report_progress', 'report_delay'],
  delayed: ['resume', 'arrive', 'report_progress', 'report_delay'],
  delivering: ['complete_stop'],
  completed: [],
  cancelled: [],
};

/* ------------------------------------------------------------------ */
/* Stops                                                                */
/* ------------------------------------------------------------------ */

const isOpenStop = (s: TripStop) => s.status === 'pending' || s.status === 'arrived';

export function orderedStops(trip: Trip): TripStop[] {
  return [...trip.stops].sort((a, b) => a.sequence - b.sequence);
}

/** The stop the driver is at (arrived) or heading to (first pending). */
export function currentStop(trip: Trip): TripStop | undefined {
  const stops = orderedStops(trip);
  return stops.find((s) => s.status === 'arrived') ?? stops.find((s) => s.status === 'pending');
}

export function stopCounts(trip: Trip) {
  const live = trip.stops.filter((s) => s.status !== 'cancelled');
  return {
    total: live.length,
    done: live.filter((s) => s.status === 'delivered' || s.status === 'failed').length,
  };
}

/* ------------------------------------------------------------------ */
/* What can happen next                                                 */
/* ------------------------------------------------------------------ */

export function allowedActions(trip: Trip): TripActionType[] {
  return ALLOWED[trip.status].filter((a) => {
    // Progress only makes sense once the vehicle is moving.
    if (a === 'report_progress') return Boolean(trip.departedAt) && nextProgressOptions(trip).length > 0;
    // A delay reported before departure must be cleared before arriving.
    if (a === 'arrive') return Boolean(trip.departedAt) && trip.stops.some((s) => s.status === 'pending');
    return true;
  });
}

export function canPerform(trip: Trip, type: TripActionType): boolean {
  return allowedActions(trip).includes(type);
}

/** The main "next step" for a driver, in plain language. */
export interface PrimaryStep {
  type: 'accept' | 'start_loading' | 'depart' | 'resume' | 'arrive' | 'complete_stop';
  label: string;
  confirmTitle: string;
  confirmBody: (trip: Trip) => string;
}

const stopName = (trip: Trip) => {
  const s = currentStop(trip);
  return s ? `${s.place.name}, ${s.place.city}` : 'the delivery point';
};

const STEPS: Record<PrimaryStep['type'], PrimaryStep> = {
  accept: {
    type: 'accept',
    label: 'Accept trip',
    confirmTitle: 'Accept this trip?',
    confirmBody: (t) =>
      `Confirm you will take ${t.reference}, collecting at ${t.origin.name}. Your fleet manager will see that you accepted.`,
  },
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
    label: 'Arrived at stop',
    confirmTitle: 'Record arrival?',
    confirmBody: (t) => `Confirm you have arrived at ${stopName(t)} and offloading can start.`,
  },
  complete_stop: {
    type: 'complete_stop',
    label: 'Record delivery',
    confirmTitle: 'Record delivery',
    confirmBody: (t) => `Record the outcome at ${stopName(t)}.`,
  },
};

export function primaryStep(trip: Trip): PrimaryStep | null {
  switch (trip.status) {
    case 'dispatched':
      return STEPS.accept;
    case 'accepted':
      return STEPS.start_loading;
    case 'loading':
      return STEPS.depart;
    case 'in_transit':
      return STEPS.arrive;
    case 'delayed':
      return STEPS.resume;
    case 'delivering':
      return STEPS.complete_stop;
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

export type StopDeliveryField = 'outcome' | 'receivedBy' | 'quantityDelivered' | 'failureReason' | 'notes';

export function validateStopDelivery(input: Partial<StopDeliveryInput>, allocated: number) {
  const errors: Partial<Record<StopDeliveryField, string>> = {};
  const notes = input.notes?.trim() ?? '';
  if (!input.outcome) {
    errors.outcome = 'Choose what happened at this stop.';
    return errors;
  }
  if (input.outcome === 'failed') {
    if (!input.failureReason) errors.failureReason = 'Choose why the delivery could not be made.';
    if (input.failureReason === 'other' && notes.length < 3) errors.notes = 'Describe what happened.';
  } else {
    const name = input.receivedBy?.trim() ?? '';
    if (!name) errors.receivedBy = 'Enter the name of the person who received the cargo.';
    else if (name.length < 2) errors.receivedBy = 'Enter the receiver’s full name.';
    else if (name.length > 80) errors.receivedBy = 'Keep the name under 80 characters.';
    const q = input.quantityDelivered;
    if (input.outcome === 'delivered_with_exceptions') {
      if (q === undefined || !Number.isInteger(q) || q < 1) errors.quantityDelivered = 'Enter how many were accepted (1 or more).';
      else if (q > allocated) errors.quantityDelivered = `This stop carries ${allocated}. Enter ${allocated} or fewer.`;
      if (notes.length < 3) errors.notes = 'Describe the exception (short, damaged, refused items…).';
    }
  }
  if (notes.length > NOTE_MAX_LENGTH) errors.notes = `Keep the note under ${NOTE_MAX_LENGTH} characters.`;
  return errors;
}

/** Kept for callers of the Stage 2 API. */
export function validateDelivery(input: { receivedBy?: string; note?: string }) {
  const e = validateStopDelivery({ outcome: 'delivered', receivedBy: input.receivedBy, notes: input.note }, 1);
  return { receivedBy: e.receivedBy, note: e.notes };
}

/* ------------------------------------------------------------------ */
/* Applying an action                                                   */
/* ------------------------------------------------------------------ */

/** @deprecated Stage 2 name; use DomainError. */
export const WorkflowError = DomainError;
/** @deprecated Stage 2 name; use DomainError. */
export type WorkflowError = DomainError;
export type WorkflowRecords = FleetRecords;

const DONE_MESSAGE: Record<TripActionType, string> = {
  accept: 'Trip accepted. Your fleet manager can see it.',
  start_loading: 'Loading started.',
  depart: 'Departure recorded.',
  report_progress: 'Progress update sent.',
  report_delay: 'Delay reported. Your fleet manager has been alerted.',
  resume: 'Delay cleared.',
  arrive: 'Arrival recorded.',
  complete_stop: 'Delivery recorded.',
};

export function describeActionDone(type: TripActionType, trip?: Trip): string {
  if (type === 'complete_stop' && trip) {
    return trip.status === 'completed' ? 'Delivery recorded. Trip complete.' : 'Delivery recorded. Head to the next stop.';
  }
  return DONE_MESSAGE[type];
}

function evidencePlaceholders(ctx: OpContext, outcome: DeliveryOutcome): EvidenceRef[] {
  const photo: EvidenceRef = { id: ctx.newId('ev'), kind: 'photo', status: 'pending_capture', clientVisible: true };
  if (outcome === 'failed') return [{ ...photo, clientVisible: false }];
  return [photo, { id: ctx.newId('ev'), kind: 'signature', status: 'pending_capture', clientVisible: true }];
}

/**
 * Validates and applies `action` to the trip, mutating `records` in place
 * (callers pass a working copy). Returns the updated trip.
 */
export function applyTripAction(
  records: FleetRecords,
  tripId: string,
  action: TripAction,
  actor: Actor,
  now: Date,
  newId: (prefix: string) => string,
): Trip {
  const ctx: OpContext = { records, actor, now, newId };
  const trip = records.trips.find((t) => t.id === tripId);
  if (!trip) throw new DomainError('not_found', 'This trip no longer exists.');
  if (actor.role !== 'driver' || !trip.driverId || actor.driverId !== trip.driverId || trip.status === 'planned') {
    throw new DomainError('forbidden', 'Only the driver assigned to this trip can update it.');
  }
  if (!canPerform(trip, action.type)) {
    throw new DomainError(
      'conflict',
      trip.status === 'cancelled'
        ? 'This trip was cancelled by your fleet manager.'
        : 'This trip has changed since you opened it. The latest status is now shown — please check and try again.',
    );
  }

  const at = now.toISOString();
  const vehicle = records.vehicles.find((v) => v.id === trip.vehicleId);
  const driver = records.drivers.find((d) => d.id === trip.driverId);
  const ref = { kind: 'trip' as const, id: trip.id };

  const setStatus = (status: TripStatus, note?: string) => {
    trip.status = status;
    trip.statusHistory.push({ status, at, byName: actor.displayName, byRole: actor.role, note });
  };

  switch (action.type) {
    case 'accept': {
      setStatus('accepted');
      trip.acceptedAt = at;
      logActivity(ctx, 'trip_accepted', `${trip.reference} accepted by ${actor.displayName}`, ref);
      break;
    }
    case 'start_loading': {
      const busy = records.trips.some(
        (t) => t.id !== trip.id && t.driverId === trip.driverId && UNDER_WAY_STATUSES.includes(t.status),
      );
      if (busy) throw new DomainError('not_allowed', 'Finish your current trip before starting the next one.');
      if (vehicle && (vehicle.status === 'maintenance' || vehicle.status === 'out_of_service')) {
        throw new DomainError('not_allowed', `${vehicle.fleetNumber} is not available. Contact your fleet manager.`);
      }
      const vehicleBusy = records.trips.some(
        (t) => t.id !== trip.id && t.vehicleId && t.vehicleId === trip.vehicleId && UNDER_WAY_STATUSES.includes(t.status),
      );
      if (vehicleBusy) throw new DomainError('not_allowed', `${vehicle?.fleetNumber ?? 'The vehicle'} is still on another trip. Contact your fleet manager.`);
      setStatus('loading');
      if (vehicle) vehicle.status = 'on_trip';
      if (driver) driver.status = 'on_trip';
      logActivity(ctx, 'trip_loading', `${trip.reference} started loading at ${trip.origin.name}, ${trip.origin.city}`, ref);
      break;
    }
    case 'depart': {
      setStatus('in_transit');
      trip.departedAt = at;
      trip.progress = Math.max(trip.progress, 0.02);
      logActivity(ctx, 'trip_departed', `${trip.reference} departed ${trip.origin.name}, ${trip.origin.city}`, ref);
      break;
    }
    case 'report_progress': {
      if (!nextProgressOptions(trip).includes(action.progress)) {
        throw new DomainError('invalid', 'Choose a progress point ahead of the last update.');
      }
      trip.progress = action.progress;
      logActivity(ctx, 'trip_progress', `${trip.reference} reported ${Math.round(action.progress * 100)}% of the way to ${stopName(trip)}`, ref);
      break;
    }
    case 'report_delay': {
      const errors = validateDelay(action);
      if (Object.keys(errors).length) throw new DomainError('invalid', Object.values(errors)[0]!);
      const note = action.note?.trim() || undefined;
      const shift = action.minutes * 60_000;
      const revisedEta = new Date(Date.parse(trip.estimatedArrivalAt) + shift);
      trip.estimatedArrivalAt = revisedEta.toISOString();
      trip.stops.forEach((s) => {
        if (isOpenStop(s) && s.plannedArrivalAt) s.plannedArrivalAt = new Date(Date.parse(s.plannedArrivalAt) + shift).toISOString();
      });
      trip.delay = { reason: action.reason, minutes: action.minutes, note, reportedAt: at };
      setStatus('delayed', `${delayReasonLabel[action.reason]} · +${action.minutes} min${note ? ` · ${note}` : ''}`);

      const openOrderIds = new Set(trip.stops.filter(isOpenStop).map((s) => s.orderId));
      const deadline = Math.min(...records.orders.filter((o) => openOrderIds.has(o.id)).map((o) => Date.parse(o.requiredDeliveryBy)));
      const late = Number.isFinite(deadline) && revisedEta.getTime() > deadline;
      raiseAlert(ctx, {
        severity: late ? 'critical' : 'warning',
        category: 'trip_delay',
        title: `Trip ${trip.reference} delayed`,
        message:
          `${actor.displayName} reported: ${delayReasonLabel[action.reason].toLowerCase()}, about ${action.minutes} min. ` +
          (late ? 'The revised ETA is after the required delivery time.' : 'Still within the required delivery time.') +
          (note ? ` Note: “${note}”` : ''),
        related: ref,
      });
      logActivity(ctx, 'trip_delayed', `${trip.reference} delayed — ${delayReasonLabel[action.reason].toLowerCase()}, +${action.minutes} min`, ref);
      break;
    }
    case 'resume': {
      trip.delay = undefined;
      setStatus(trip.departedAt ? 'in_transit' : 'loading', 'Delay cleared');
      logActivity(ctx, 'trip_resumed', `${trip.reference} moving again towards ${stopName(trip)}`, ref);
      break;
    }
    case 'arrive': {
      const stop = orderedStops(trip).find((s) => s.status === 'pending')!;
      const { total } = stopCounts(trip);
      trip.delay = undefined;
      stop.status = 'arrived';
      stop.arrivedAt = at;
      trip.arrivedAt = at;
      trip.progress = Math.max(trip.progress, stop.sequence >= total ? 1 : stop.sequence / total);
      setStatus('delivering', total > 1 ? `Stop ${stop.sequence} of ${total}: ${stop.place.name}` : undefined);
      logActivity(ctx, 'trip_arrived', `${trip.reference} arrived at ${stop.place.name}, ${stop.place.city}`, ref);
      break;
    }
    case 'complete_stop': {
      const stop = trip.stops.find((s) => s.status === 'arrived');
      if (!stop) throw new DomainError('conflict', 'Record your arrival at the stop first.');
      const errors = validateStopDelivery(action, stop.quantity);
      if (Object.keys(errors).length) throw new DomainError('invalid', Object.values(errors)[0]!, errors as Record<string, string>);

      const failed = action.outcome === 'failed';
      const quantityDelivered = failed ? 0 : action.outcome === 'delivered' ? stop.quantity : action.quantityDelivered;
      const notes = action.notes?.trim() || undefined;
      stop.status = failed ? 'failed' : 'delivered';
      stop.delivery = {
        outcome: action.outcome,
        receivedBy: failed ? undefined : action.receivedBy!.trim(),
        quantityDelivered,
        deliveredAt: at,
        recordedAt: at,
        recordedBy: { name: actor.displayName, role: actor.role },
        notes,
        failureReason: failed ? action.failureReason : undefined,
        evidence: evidencePlaceholders(ctx, action.outcome),
      };
      const order = records.orders.find((o) => o.id === stop.orderId);
      const orderRef = order?.reference ?? 'order';

      if (failed) {
        raiseAlert(ctx, {
          severity: 'critical',
          category: 'delivery',
          title: `Delivery failed — ${orderRef}`,
          message: `${trip.reference} could not deliver at ${stop.place.name}: ${failedReasonLabel[action.failureReason!].toLowerCase()}.${notes ? ` “${notes}”` : ''} The quantity needs replanning.`,
          related: order ? { kind: 'order', id: order.id } : ref,
        });
        logActivity(ctx, 'stop_failed', `${trip.reference} delivery failed at ${stop.place.name} (${orderRef})`, ref);
        logActivity(ctx, 'delivery_exception', `Delivery exception on ${orderRef}: not delivered (${trip.reference})`, order ? { kind: 'order', id: order.id } : ref, [
          `Reason: ${failedReasonLabel[action.failureReason!]}`,
          `Quantity not delivered: ${stop.quantity}`,
          ...(notes ? [`Driver note: ${notes}`] : []),
        ]);
      } else {
        if (quantityDelivered < stop.quantity) {
          raiseAlert(ctx, {
            severity: 'warning',
            category: 'delivery',
            title: `Short delivery — ${orderRef}`,
            message: `${quantityDelivered} of ${stop.quantity} accepted at ${stop.place.name}.${notes ? ` “${notes}”` : ''} The balance needs replanning.`,
            related: order ? { kind: 'order', id: order.id } : ref,
          });
        }
        logActivity(
          ctx,
          'stop_delivered',
          `${trip.reference} delivered at ${stop.place.name} (${orderRef}) — received by ${stop.delivery.receivedBy}${action.outcome === 'delivered_with_exceptions' ? ', with exceptions' : ''}`,
          ref,
        );
        if (action.outcome === 'delivered_with_exceptions') {
          logActivity(ctx, 'delivery_exception', `Delivery exception on ${orderRef}: ${quantityDelivered} of ${stop.quantity} accepted (${trip.reference})`, order ? { kind: 'order', id: order.id } : ref, [
            `Received by ${stop.delivery.receivedBy}`,
            `Short by ${stop.quantity - quantityDelivered}`,
            ...(notes ? [`Driver note: ${notes}`] : []),
          ]);
        }
      }

      const remaining = trip.stops.some((s) => s.status === 'pending');
      trip.arrivedAt = undefined;
      if (remaining) {
        setStatus('in_transit', `Stop ${stop.sequence} ${failed ? 'failed' : 'delivered'}`);
      } else {
        setStatus('completed');
        trip.completedAt = at;
        trip.progress = 1;
        if (vehicle?.status === 'on_trip') vehicle.status = 'available';
        if (driver?.status === 'on_trip') driver.status = 'available';
        logActivity(ctx, 'trip_completed', `${trip.reference} completed — ${stopCounts(trip).total} stop(s)`, ref);
      }
      break;
    }
  }

  trip.lastStatusUpdateAt = at;
  syncOrdersForTrip(ctx, trip);
  return trip;
}
