import { createSampleDataset } from '@/data/sampleData';
import { approvalBlocker, approveAmendment, rejectAmendment, requestAmendment } from './amendments';
import { DEFAULT_COMPLIANCE, updateCompliance } from './compliance';
import { checkAssignment, dispatchTrip } from './dispatch';
import { driverEligibility, vehicleEligibility } from './eligibility';
import { DomainError } from './errors';
import { updateDriverLicence, type DriverLicenceInput } from './fleet';
import {
  closeOrderShort,
  confirmOrder,
  createOrder,
  orderFulfilment,
  orderIssues,
  orderToInput,
  updateOrder,
  type OrderInput,
} from './orders';
import { cancelTrip, createTrip, updateTripPlan, type TripPlanInput } from './planning';
import type { Actor, OpContext } from './records';
import { applyTripAction, type TripAction } from './tripWorkflow';

const now = new Date('2026-03-02T10:00:00Z');
const H = (h: number) => new Date(now.getTime() + h * 3_600_000).toISOString();
const manager: Actor = { displayName: 'Test Manager', role: 'manager' };
const reviewer: Actor = { displayName: 'Second Manager', role: 'manager' };
const johannes: Actor = { displayName: 'Johannes Botha', role: 'driver', driverId: 'dr-11' };

function setup() {
  const records = createSampleDataset(now);
  let seq = 0;
  const ctx = (actor: Actor = manager): OpContext => ({ records, actor, now, newId: (p) => `${p}-x${seq++}` });
  const order = (id: string) => records.orders.find((o) => o.id === id)!;
  const trip = (id: string) => records.trips.find((t) => t.id === id)!;
  return { records, ctx, order, trip };
}

const errorOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainError) return e;
    throw e;
  }
  throw new Error('expected a DomainError');
};

function orderInput(over: Partial<OrderInput> = {}): OrderInput {
  return {
    clientId: 'cl-03',
    priority: 'standard',
    collection: { place: { name: 'LRI Depot – Pinetown', street: '48 Shepstone Road', city: 'Pinetown', province: 'KwaZulu-Natal' }, contact: { name: 'N. Dube', phone: '+27 31 555 0210' } },
    delivery: { place: { name: 'Isipingo Warehouse', street: '4 Old Main Road', city: 'Durban', province: 'KwaZulu-Natal' }, contact: { name: 'Receiving', phone: '031 555 0999' } },
    cargo: { description: 'Paving blocks', quantity: 20, unit: 'pallets', weightKg: 16_000, handling: [] },
    collectionDate: H(24),
    requiredDeliveryBy: H(48),
    ...over,
  };
}

const plan = (orderId: string, quantity: number, depH = 24): TripPlanInput => ({
  stops: [{ orderId, quantity }],
  plannedDepartureAt: H(depH),
  estimatedArrivalAt: H(depH + 4),
});

/** Dispatches to LRI-013 / Johannes Botha and runs the trip to one delivery. */
function runTrip(s: ReturnType<typeof setup>, tripId: string, delivery: Extract<TripAction, { type: 'complete_stop' }>) {
  dispatchTrip(s.ctx(), tripId, { vehicleId: 'vh-13', driverId: 'dr-11', acknowledgedWarnings: true });
  const step = (a: TripAction) => applyTripAction(s.records, tripId, a, johannes, now, s.ctx().newId);
  for (const type of ['accept', 'start_loading', 'depart', 'arrive'] as const) step({ type });
  step(delivery);
}

describe('incomplete drafts', () => {
  const blank: OrderInput = {
    clientId: 'cl-03',
    priority: 'standard',
    collection: { place: { name: '', city: '', province: '' }, contact: { name: '', phone: '' } },
    delivery: { place: { name: 'Isipingo Warehouse', city: '', province: '' }, contact: { name: '', phone: '' } },
    cargo: { description: 'Paving blocks', quantity: undefined, unit: '', handling: [] },
    collectionDate: '',
    requiredDeliveryBy: '',
  };

  it('saves what was entered and lists what is missing', () => {
    const { ctx, records } = setup();
    const draft = createOrder(ctx(), blank, 'draft');
    expect(draft).toMatchObject({ status: 'draft', cargo: { description: 'Paving blocks', quantity: 0 }, delivery: { place: { name: 'Isipingo Warehouse' } } });
    const issues = orderIssues(draft, records, now);
    expect(Object.keys(issues)).toEqual(expect.arrayContaining(['collection.place.name', 'cargo.quantity', 'cargo.unit', 'collectionDate']));
    expect(issues['cargo.description']).toBeUndefined();
    expect(draft.history[0]?.note).toMatch(/still missing/);
  });

  it('still needs a client, and storable numbers', () => {
    const { ctx } = setup();
    expect(errorOf(() => createOrder(ctx(), { ...blank, clientId: '' }, 'draft')).fieldErrors).toHaveProperty('clientId');
    const bad = { ...blank, cargo: { ...blank.cargo, quantity: Number('abc') } };
    expect(errorOf(() => createOrder(ctx(), bad, 'draft')).fieldErrors).toHaveProperty(['cargo.quantity']);
  });

  it('can’t be confirmed, planned or dispatched until complete', () => {
    const { ctx, order } = setup();
    const draft = createOrder(ctx(), blank, 'draft');
    const e = errorOf(() => confirmOrder(ctx(), draft.id));
    expect(e.code).toBe('invalid');
    expect(Object.keys(e.fieldErrors ?? {})).toContain('cargo.quantity');
    expect(errorOf(() => createTrip(ctx(), plan(draft.id, 1))).fieldErrors?.['stops.0.orderId']).toMatch(/draft/);

    // Complete it later and confirm in one step.
    updateOrder(ctx(), draft.id, orderInput(), { confirm: true });
    expect(order(draft.id).status).toBe('confirmed');
    expect(order(draft.id).history.some((h) => h.changes?.some((c) => c.label === 'Quantity' && c.from === 'Not set' && c.to === '20'))).toBe(true);
  });

  it('keeps a draft a draft when saved again incomplete', () => {
    const { ctx, order } = setup();
    const draft = createOrder(ctx(), blank, 'draft');
    updateOrder(ctx(), draft.id, { ...blank, clientReference: 'PO-77' });
    expect(order(draft.id)).toMatchObject({ status: 'draft', clientReference: 'PO-77' });
  });
});

describe('editing confirmed orders', () => {
  it('records previous values when there are no trips yet', () => {
    const { ctx, order, records } = setup();
    const o = createOrder(ctx(), orderInput(), 'confirm');
    updateOrder(ctx(), o.id, orderInput({ cargo: { ...orderInput().cargo, quantity: 24 } }));
    expect(order(o.id).cargo.quantity).toBe(24);
    expect(order(o.id).history.at(-1)?.changes).toEqual([{ field: 'cargo.quantity', label: 'Quantity', from: '20', to: '24' }]);
    expect(records.activity.at(-1)).toMatchObject({ type: 'order_updated', reference: o.reference, details: ['Quantity: 20 → 24'] });
  });
});

describe('order amendments', () => {
  function withPlannedTrip() {
    const s = setup();
    const o = createOrder(s.ctx(), orderInput(), 'confirm');
    const t = createTrip(s.ctx(), plan(o.id, 20));
    return { ...s, o, t };
  }
  const moved = (o: Parameters<typeof orderToInput>[0]) => {
    const input = orderToInput(o);
    return { ...input, delivery: { ...input.delivery, place: { ...input.delivery.place, street: '9 New Road' } } };
  };

  it('records the request without changing the order', () => {
    const { ctx, order, o, records } = withPlannedTrip();
    expect(errorOf(() => requestAmendment(ctx(), o.id, moved(o), '')).fieldErrors).toHaveProperty('reason');
    const a = requestAmendment(ctx(), o.id, moved(o), 'Client moved receiving bay');
    expect(a).toMatchObject({ status: 'pending', reference: 'AM-1001', reason: 'Client moved receiving bay' });
    expect(a.changes).toEqual([expect.objectContaining({ label: 'Delivery address', to: expect.stringContaining('9 New Road') })]);
    expect(a.impacts).toEqual([expect.objectContaining({ impact: 'replan' })]);
    expect(order(o.id).delivery.place.street).toBe('4 Old Main Road');
    expect(records.activity.at(-1)).toMatchObject({ type: 'order_amendment_requested', reference: o.reference });
    // Only one open request per order.
    expect(errorOf(() => requestAmendment(ctx(), o.id, moved(o), 'Again')).code).toBe('conflict');
  });

  it('applies on approval, keeps previous values, and forces a re-plan before dispatch', () => {
    const { ctx, order, trip, o, t, records } = withPlannedTrip();
    const a = requestAmendment(ctx(), o.id, moved(o), 'Client moved receiving bay');
    approveAmendment(ctx(reviewer), a.id);
    expect(order(o.id).delivery.place.street).toBe('9 New Road');
    expect(order(o.id).history.at(-1)).toMatchObject({ by: { name: 'Second Manager' }, changes: [expect.objectContaining({ from: expect.stringContaining('4 Old Main Road') })] });
    expect(trip(t.id).replanRequired?.amendmentReference).toBe('AM-1001');
    expect(trip(t.id).stops[0]?.place.street).toBe('4 Old Main Road');

    const check = checkAssignment(records, trip(t.id), 'vh-13', 'dr-11', now);
    expect(check.canDispatch).toBe(false);
    expect(errorOf(() => dispatchTrip(ctx(), t.id, { vehicleId: 'vh-13', driverId: 'dr-11', acknowledgedWarnings: true })).message).toMatch(/re-plan/i);

    updateTripPlan(ctx(), t.id, plan(o.id, 20));
    expect(trip(t.id).replanRequired).toBeUndefined();
    expect(trip(t.id).stops[0]?.place.street).toBe('9 New Road');
    dispatchTrip(ctx(), t.id, { vehicleId: 'vh-13', driverId: 'dr-11', acknowledgedWarnings: true });
    expect(trip(t.id).status).toBe('dispatched');
  });

  it('won’t approve while an affected trip is dispatched — never silently overwrites it', () => {
    const { ctx, order, o, t } = withPlannedTrip();
    const a = requestAmendment(ctx(), o.id, moved(o), 'Client moved receiving bay');
    dispatchTrip(ctx(), t.id, { vehicleId: 'vh-13', driverId: 'dr-11', acknowledgedWarnings: true });
    expect(errorOf(() => approveAmendment(ctx(), a.id)).message).toMatch(/dispatched.*Cancel it or wait/);
    expect(order(o.id).delivery.place.street).toBe('4 Old Main Road');
    cancelTrip(ctx(), t.id, 'Address changing');
    approveAmendment(ctx(), a.id);
    expect(order(o.id).delivery.place.street).toBe('9 New Road');
  });

  it('refuses a request the order has moved on from', () => {
    const { ctx, records, o } = withPlannedTrip();
    const a = requestAmendment(ctx(), o.id, moved(o), 'Client moved receiving bay');
    records.orders.find((x) => x.id === o.id)!.delivery.place.street = 'Changed elsewhere';
    expect(approvalBlocker(records, a)).toMatch(/changed after this request/);
  });

  it('can be rejected with a reason, leaving the order as it was', () => {
    const { ctx, order, o, records } = withPlannedTrip();
    const a = requestAmendment(ctx(), o.id, moved(o), 'Client moved receiving bay');
    expect(errorOf(() => rejectAmendment(ctx(), a.id, ' ')).code).toBe('invalid');
    rejectAmendment(ctx(), a.id, 'Client confirmed the old bay');
    expect(records.amendments[0]).toMatchObject({ status: 'rejected', reviewNote: 'Client confirmed the old bay' });
    expect(order(o.id).delivery.place.street).toBe('4 Old Main Road');
  });

  it('allows more quantity without re-planning, but not less than delivered', () => {
    const { ctx, trip, o, t } = withPlannedTrip();
    const input = orderToInput(o);
    const a = requestAmendment(ctx(), o.id, { ...input, cargo: { ...input.cargo, quantity: 26 } }, 'Client added 6 pallets');
    expect(a.impacts[0]?.impact).toBe('none');
    approveAmendment(ctx(), a.id);
    expect(trip(t.id).replanRequired).toBeUndefined();
    expect(errorOf(() => requestAmendment(ctx(), o.id, { ...input, unit: 'units', cargo: { ...input.cargo, unit: 'units' } } as OrderInput, 'x')).fieldErrors).toHaveProperty(['cargo.unit']);
  });
});

describe('short delivery', () => {
  it('leaves the order open with the balance to re-plan, then closes only on a manager’s decision', () => {
    const s = setup();
    const { ctx, order, records } = s;
    const o = createOrder(ctx(), orderInput(), 'confirm');
    const t = createTrip(ctx(), plan(o.id, 20));
    runTrip(s, t.id, { type: 'complete_stop', outcome: 'delivered_with_exceptions', quantityDelivered: 15, receivedBy: 'R. Pillay', notes: '5 pallets damaged' });

    expect(order(o.id).status).toBe('partially_fulfilled');
    const f = orderFulfilment(order(o.id), records.trips);
    expect(f).toMatchObject({ delivered: 15, failed: 5, outstanding: 5, unplanned: 5 });
    expect(records.activity.find((a) => a.type === 'delivery_exception')).toMatchObject({ reference: o.reference, actorName: 'Johannes Botha' });

    // Re-planning the balance is possible; closing is blocked while it's on a trip.
    const balance = createTrip(ctx(), plan(o.id, 5, 30));
    expect(errorOf(() => closeOrderShort(ctx(), o.id, { reason: 'client_accepted_shortfall' })).message).toMatch(/still on open trips/);
    cancelTrip(ctx(), balance.id, 'Client accepted shortfall');

    expect(errorOf(() => closeOrderShort(ctx(), o.id, { reason: 'other' })).fieldErrors).toHaveProperty('notes');
    closeOrderShort(ctx(reviewer), o.id, { reason: 'client_accepted_shortfall', notes: 'Agreed with R. Pillay by phone' });
    expect(order(o.id)).toMatchObject({
      status: 'closed_short',
      shortClosure: { by: { name: 'Second Manager' }, quantityDelivered: 15, quantityOutstanding: 5, notes: 'Agreed with R. Pillay by phone' },
    });
    expect(records.activity.at(-1)).toMatchObject({ type: 'order_closed_short', actorName: 'Second Manager', reference: o.reference });
    expect(errorOf(() => createTrip(ctx(), plan(o.id, 5, 40))).fieldErrors?.['stops.0.orderId']).toMatch(/closed short/);
  });

  it('won’t close an order with nothing delivered or attempted', () => {
    const { ctx } = setup();
    const o = createOrder(ctx(), orderInput(), 'confirm');
    expect(errorOf(() => closeOrderShort(ctx(), o.id, { reason: 'stock_unavailable' })).message).toMatch(/Cancel the order instead/);
  });
});

describe('driver licence and PrDP', () => {
  const input = (over: Partial<DriverLicenceInput> = {}): DriverLicenceInput => ({
    licenceNumber: 'DEMO480421',
    licenceCode: 'EC',
    licenceExpiry: H(24 * 400),
    hasPrdp: true,
    pdpNumber: '',
    pdpCategories: ['G'],
    pdpExpiry: H(24 * 300),
    note: 'Renewal card seen',
    ...over,
  });

  it('validates, keeps previous values, and audits the change', () => {
    const { ctx, records } = setup();
    expect(errorOf(() => updateDriverLicence(ctx(), 'dr-13', input({ licenceNumber: '12', note: '' }))).fieldErrors).toMatchObject({
      licenceNumber: expect.any(String),
      note: expect.any(String),
    });
    expect(errorOf(() => updateDriverLicence(ctx(), 'dr-13', input({ pdpCategories: [], pdpExpiry: '' }))).fieldErrors).toHaveProperty('pdpExpiry');
    const before = records.drivers.find((d) => d.id === 'dr-13')!;
    expect(before.pdpExpiry).toBeUndefined();
    updateDriverLicence(ctx(), 'dr-13', input());
    const d = records.drivers.find((x) => x.id === 'dr-13')!;
    expect(d).toMatchObject({ licenceCode: 'EC', pdpCategories: ['G'] });
    expect(d.changeHistory?.[0]?.changes.map((c) => c.label)).toEqual(expect.arrayContaining(['Licence code', 'PrDP held', 'PrDP expiry']));
    expect(d.changeHistory?.[0]?.changes.find((c) => c.label === 'Licence code')).toMatchObject({ from: 'Code B', to: 'Code EC' });
    expect(records.activity.at(-1)).toMatchObject({ type: 'driver_licence_updated', reference: 'Priya Pillay' });
    // Priya can now be considered for a truck tractor.
    expect(driverEligibility(records, records.trips.find((t) => t.id === 'tr-12')!, 'dr-13', 'vh-13', now).blockers.join()).not.toMatch(/licence|PrDP/i);
    expect(errorOf(() => updateDriverLicence(ctx(), 'dr-13', input())).message).toMatch(/Nothing has changed/);
  });

  it('is limited to managers and alerts when a dispatched trip is affected', () => {
    const { ctx, records } = setup();
    expect(errorOf(() => updateDriverLicence(ctx(johannes), 'dr-11', input())).code).toBe('forbidden');
    // TRP-1193 is dispatched to Musa Gumede (dr-07); an expired licence makes it fail the checks.
    const musa = records.drivers.find((d) => d.id === 'dr-07')!;
    updateDriverLicence(ctx(), 'dr-07', input({ licenceNumber: musa.licenceNumber!, licenceExpiry: H(-24), note: 'Licence card expired' }));
    expect(records.alerts.at(-1)).toMatchObject({ severity: 'critical', title: expect.stringMatching(/Musa Gumede no longer eligible/) });
  });
});

describe('configurable compliance rules', () => {
  it('drives licence compatibility and the disc warning threshold, and is audited', () => {
    const { ctx, records, trip } = setup();
    const t = trip('tr-12');
    records.vehicles.find((v) => v.id === 'vh-13')!.licenceDiscExpiry = H(24 * 60);
    expect(vehicleEligibility(records, t, 'vh-13', now).warnings.join()).not.toMatch(/Licence disc expires soon/);
    expect(driverEligibility(records, t, 'dr-04', 'vh-13', now).warnings.join()).toMatch(/manager’s confirmation/);
    updateCompliance(ctx(), {
      ...DEFAULT_COMPLIANCE,
      licenceRules: { ...DEFAULT_COMPLIANCE.licenceRules, truck_tractor: { EC: 'ok' } },
      discWarningDays: 90,
    });
    expect(driverEligibility(records, t, 'dr-04', 'vh-13', now).blockers.join()).toMatch(/isn’t allowed/);
    expect(vehicleEligibility(records, t, 'vh-13', now).warnings.join()).toMatch(/Licence disc expires soon/);
    expect(records.activity.at(-1)).toMatchObject({ type: 'compliance_rules_updated', details: expect.arrayContaining([expect.stringMatching(/EC1: Allowed — confirm → Not allowed/)]) });
    expect(errorOf(() => updateCompliance(ctx(), { ...records.compliance, discWarningDays: -1 })).fieldErrors).toHaveProperty('discWarningDays');
  });

  it('still blocks a disc that expires before the trip ends, whatever the threshold', () => {
    const { records, trip } = setup();
    const v = records.vehicles.find((x) => x.id === 'vh-13')!;
    v.licenceDiscExpiry = H(26);
    records.compliance.discWarningDays = 0;
    expect(vehicleEligibility(records, trip('tr-12'), 'vh-13', now).blockers.join()).toMatch(/before this trip ends/);
  });
});

describe('audit records', () => {
  it('records actor, time, action and reference for planning and dispatch', () => {
    const { ctx, records } = setup();
    const o = createOrder(ctx(), orderInput(), 'confirm');
    const t = createTrip(ctx(), plan(o.id, 20));
    dispatchTrip(ctx(), t.id, { vehicleId: 'vh-13', driverId: 'dr-11', acknowledgedWarnings: true });
    const types = records.activity.slice(-5).map((a) => a.type);
    expect(types).toEqual(['order_confirmed', 'trip_planned', 'vehicle_assigned', 'driver_assigned', 'trip_dispatched']);
    for (const a of records.activity.slice(-5)) {
      expect(a).toMatchObject({ actorName: 'Test Manager', actorRole: 'manager', occurredAt: now.toISOString() });
      expect(a.reference).toMatch(/^(TO|TRP)-\d+$/);
    }
    cancelTrip(ctx(), t.id, 'Client postponed');
    expect(records.activity.at(-1)).toMatchObject({ type: 'trip_cancelled', reference: t.reference, details: ['Reason: Client postponed'] });
  });
});
