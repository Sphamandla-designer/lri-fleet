/**
 * Order amendments.
 *
 * Once trips are planned for an order, its critical fields (addresses,
 * contacts, cargo, dates, instructions) are locked. A change is recorded as an
 * amendment request with the previous and requested values and the trips it
 * affects. Nothing changes until a manager reviews it:
 *  - approve: values are applied, previous values stay in the amendment and the
 *    order history, and affected planned trips must be re-planned before dispatch;
 *  - reject: the order is unchanged.
 * Approval is refused while an affected trip is dispatched or under way, so a
 * confirmed transport arrangement is never silently overwritten.
 */
import { DomainError } from './errors';
import { formatQuantity } from './labels';
import {
  activeTripsForOrder,
  applyInput,
  CLOSED_STATUSES,
  describeChange,
  diffOrder,
  HARD_LOCKED_FIELDS,
  orderFulfilment,
  pushHistory,
  syncOrderStatus,
  validateOrderInput,
  type OrderInput,
} from './orders';
import { logActivity, nextReference, type FleetRecords, type OpContext } from './records';
import type { AmendmentTripImpact, FieldChange, OrderAmendment, TransportOrder } from './types';
import { checkMaxLength, isBlank, type FieldErrors } from './validation';

export const AMENDMENT_REASON_MAX = 280;

/** Changes that don't alter what a trip carries or where it goes. */
const NO_TRIP_IMPACT = new Set(['clientReference', 'priority', 'internalNotes', 'specialInstructions']);

function requireManager(ctx: OpContext) {
  if (ctx.actor.role !== 'manager') throw new DomainError('forbidden', 'Only fleet managers can amend orders.');
}

const OPEN_STOP = new Set(['pending', 'arrived']);

/** Does this set of changes alter any trip carrying the order? */
function affectsTrips(order: TransportOrder, changes: FieldChange[], records: FleetRecords, proposedQuantity: number | undefined): boolean {
  return changes.some((c) => {
    if (NO_TRIP_IMPACT.has(c.field)) return false;
    if (c.field === 'cargo.quantity') {
      // More to deliver: the existing plan still stands. Less than already planned: re-plan.
      const f = orderFulfilment(order, records.trips);
      return (proposedQuantity ?? 0) < f.delivered + f.allocatedOpen;
    }
    return true;
  });
}

/** How each trip carrying the order is affected. */
export function amendmentImpacts(records: FleetRecords, order: TransportOrder, changes: FieldChange[], proposedQuantity: number | undefined): AmendmentTripImpact[] {
  const affecting = affectsTrips(order, changes, records, proposedQuantity);
  return activeTripsForOrder(records.trips, order.id).map((t) => {
    const open = t.stops.some((s) => s.orderId === order.id && OPEN_STOP.has(s.status));
    const impact: AmendmentTripImpact['impact'] = !affecting || !open ? 'none' : t.status === 'planned' ? 'replan' : 'blocked';
    return { tripId: t.id, tripReference: t.reference, tripStatus: t.status, impact };
  });
}

function findOrder(records: FleetRecords, id: string) {
  const order = records.orders.find((o) => o.id === id);
  if (!order) throw new DomainError('not_found', 'This order no longer exists.');
  return order;
}

export const pendingAmendment = (records: Pick<FleetRecords, 'amendments'>, orderId: string) =>
  records.amendments.find((a) => a.orderId === orderId && a.status === 'pending');

/** Checks a requested amendment. Returns field errors plus the changes it would make. */
export function validateAmendment(records: FleetRecords, order: TransportOrder, input: OrderInput, reason: string, now: Date): { errors: FieldErrors; changes: FieldChange[] } {
  const errors = validateOrderInput(input, { records, now, checkCollectionInPast: false });
  const changes = diffOrder(order, input, records);
  for (const c of changes) {
    if ((HARD_LOCKED_FIELDS as readonly string[]).includes(c.field)) {
      errors[c.field] = c.field === 'clientId' ? 'The client can’t change once trips are planned.' : 'The unit can’t change once trips are planned.';
    }
  }
  const f = orderFulfilment(order, records.trips);
  if (input.cargo.quantity !== undefined && Number.isInteger(input.cargo.quantity) && input.cargo.quantity < f.delivered) {
    errors['cargo.quantity'] = `${formatQuantity(f.delivered, order.cargo.unit)} has already been delivered.`;
  }
  if (isBlank(reason)) errors.reason = 'Say why the order needs to change.';
  checkMaxLength(errors, 'reason', reason, AMENDMENT_REASON_MAX);
  return { errors, changes };
}

export function requestAmendment(ctx: OpContext, orderId: string, input: OrderInput, reason: string): OrderAmendment {
  requireManager(ctx);
  const order = findOrder(ctx.records, orderId);
  if (CLOSED_STATUSES.includes(order.status)) throw new DomainError('not_allowed', `A ${order.status.replace('_', ' ')} order can’t be amended.`);
  if (!activeTripsForOrder(ctx.records.trips, order.id).length) {
    throw new DomainError('not_allowed', 'No trips are planned for this order. Edit it directly instead.');
  }
  const existing = pendingAmendment(ctx.records, order.id);
  if (existing) throw new DomainError('conflict', `Amendment ${existing.reference} is already awaiting review. Approve or reject it first.`);

  const { errors, changes } = validateAmendment(ctx.records, order, input, reason, ctx.now);
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some amendment details need attention.', errors);
  if (!changes.length) throw new DomainError('invalid', 'Nothing has changed.');

  const amendment: OrderAmendment = {
    id: ctx.newId('am'),
    reference: nextReference(ctx.records.amendments.map((a) => a.reference), 'AM-', 1001),
    orderId: order.id,
    status: 'pending',
    reason: reason.trim(),
    requestedAt: ctx.now.toISOString(),
    requestedBy: { name: ctx.actor.displayName, role: ctx.actor.role },
    changes,
    proposed: structuredClone(input),
    impacts: amendmentImpacts(ctx.records, order, changes, input.cargo.quantity),
  };
  ctx.records.amendments.push(amendment);
  pushHistory(ctx, order, order.status, `Amendment ${amendment.reference} requested: ${amendment.reason}`, changes);
  logActivity(ctx, 'order_amendment_requested', `Amendment ${amendment.reference} to ${order.reference} requested`, { kind: 'order', id: order.id }, [
    ...changes.map(describeChange),
    `Reason: ${amendment.reason}`,
  ]);
  return amendment;
}

function findPending(ctx: OpContext, amendmentId: string) {
  const amendment = ctx.records.amendments.find((a) => a.id === amendmentId);
  if (!amendment) throw new DomainError('not_found', 'This amendment no longer exists.');
  if (amendment.status !== 'pending') throw new DomainError('conflict', `Amendment ${amendment.reference} has already been ${amendment.status}.`);
  return amendment;
}

/** Why an amendment can't be approved now, or null. Re-checked against current data. */
export function approvalBlocker(records: FleetRecords, amendment: OrderAmendment): string | null {
  const order = records.orders.find((o) => o.id === amendment.orderId);
  if (!order) return 'The order no longer exists.';
  if (CLOSED_STATUSES.includes(order.status)) return `The order is ${order.status.replace('_', ' ')}.`;
  const proposed = amendment.proposed as OrderInput;
  // The order must still hold the values the request was based on.
  const now = diffOrder(order, proposed, records);
  const stale = amendment.changes.filter((c) => {
    const current = now.find((x) => x.field === c.field);
    return current ? current.from !== c.from : true;
  });
  if (stale.length) return `The order changed after this request (${stale.map((c) => c.label.toLowerCase()).join(', ')}). Reject it and request the change again.`;
  const f = orderFulfilment(order, records.trips);
  if (proposed.cargo.quantity !== undefined && proposed.cargo.quantity < f.delivered) {
    return `${formatQuantity(f.delivered, order.cargo.unit)} has already been delivered — more than the requested quantity.`;
  }
  const blocked = amendmentImpacts(records, order, amendment.changes, proposed.cargo.quantity).filter((i) => i.impact === 'blocked');
  if (blocked.length) {
    return `${blocked.map((b) => `${b.tripReference} (${b.tripStatus.replace('_', ' ')})`).join(', ')} already ${blocked.length > 1 ? 'carry' : 'carries'} this order. Cancel ${blocked.length > 1 ? 'them' : 'it'} or wait until ${blocked.length > 1 ? 'they finish' : 'it finishes'} before approving.`;
  }
  return null;
}

export function approveAmendment(ctx: OpContext, amendmentId: string, note?: string): OrderAmendment {
  requireManager(ctx);
  const amendment = findPending(ctx, amendmentId);
  const blocker = approvalBlocker(ctx.records, amendment);
  if (blocker) throw new DomainError('not_allowed', blocker);
  checkNote(note);

  const order = findOrder(ctx.records, amendment.orderId);
  const proposed = amendment.proposed as OrderInput;
  const impacts = amendmentImpacts(ctx.records, order, amendment.changes, proposed.cargo.quantity);
  applyInput(order, proposed);
  order.updatedAt = ctx.now.toISOString();
  amendment.status = 'approved';
  amendment.impacts = impacts;
  amendment.reviewedAt = ctx.now.toISOString();
  amendment.reviewedBy = { name: ctx.actor.displayName, role: ctx.actor.role };
  amendment.reviewNote = note?.trim() || undefined;

  const replan = impacts.filter((i) => i.impact === 'replan');
  for (const i of replan) {
    const trip = ctx.records.trips.find((t) => t.id === i.tripId)!;
    trip.replanRequired = {
      amendmentId: amendment.id,
      amendmentReference: amendment.reference,
      reason: `${order.reference} changed (${amendment.changes.map((c) => c.label.toLowerCase()).join(', ')}).`,
      at: ctx.now.toISOString(),
    };
    logActivity(ctx, 'trip_replan_required', `${trip.reference} must be re-planned after amendment ${amendment.reference}`, { kind: 'trip', id: trip.id });
  }
  pushHistory(
    ctx,
    order,
    order.status,
    `Amendment ${amendment.reference} approved${replan.length ? ` — re-plan ${replan.map((r) => r.tripReference).join(', ')}` : ''}${amendment.reviewNote ? `. ${amendment.reviewNote}` : ''}`,
    amendment.changes,
  );
  syncOrderStatus(ctx, order);
  logActivity(ctx, 'order_amendment_approved', `Amendment ${amendment.reference} to ${order.reference} approved`, { kind: 'order', id: order.id }, [
    ...amendment.changes.map(describeChange),
    `Requested by ${amendment.requestedBy.name}: ${amendment.reason}`,
    ...(replan.length ? [`Re-plan required: ${replan.map((r) => r.tripReference).join(', ')}`] : []),
  ]);
  return amendment;
}

function checkNote(note: string | undefined) {
  if ((note?.trim().length ?? 0) > AMENDMENT_REASON_MAX) {
    throw new DomainError('invalid', `Keep the note under ${AMENDMENT_REASON_MAX} characters.`, { note: `Keep the note under ${AMENDMENT_REASON_MAX} characters.` });
  }
}

export function rejectAmendment(ctx: OpContext, amendmentId: string, reason: string): OrderAmendment {
  requireManager(ctx);
  const amendment = findPending(ctx, amendmentId);
  if (isBlank(reason)) throw new DomainError('invalid', 'Say why the amendment is rejected.', { reason: 'Say why the amendment is rejected.' });
  if (reason.trim().length > AMENDMENT_REASON_MAX) {
    throw new DomainError('invalid', `Keep the reason under ${AMENDMENT_REASON_MAX} characters.`, { reason: `Keep the reason under ${AMENDMENT_REASON_MAX} characters.` });
  }
  const order = findOrder(ctx.records, amendment.orderId);
  amendment.status = 'rejected';
  amendment.reviewedAt = ctx.now.toISOString();
  amendment.reviewedBy = { name: ctx.actor.displayName, role: ctx.actor.role };
  amendment.reviewNote = reason.trim();
  pushHistory(ctx, order, order.status, `Amendment ${amendment.reference} rejected: ${amendment.reviewNote}`);
  logActivity(ctx, 'order_amendment_rejected', `Amendment ${amendment.reference} to ${order.reference} rejected`, { kind: 'order', id: order.id }, [
    `Reason: ${amendment.reviewNote}`,
  ]);
  return amendment;
}
