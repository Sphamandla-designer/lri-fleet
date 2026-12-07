import { createSampleDataset } from '@/data/sampleData';
import { createClient, type ClientInput } from './clients';
import { checkAssignment, dispatchTrip } from './dispatch';
import { DomainError } from './errors';
import { setVehicleStatus } from './fleet';
import { cancelOrder, confirmOrder, createOrder, orderFulfilment, updateOrder, type OrderInput } from './orders';
import { cancelTrip, createTrip, updateTripPlan, type TripPlanInput } from './planning';
import type { Actor, OpContext } from './records';
import { tripsForDriver } from './selectors';
import { applyTripAction } from './tripWorkflow';
import { submitClientRequest, toClientShipmentView, visibleOrders, type Principal } from './access';

const now = new Date('2026-03-02T10:00:00Z');
const H = (h: number) => new Date(now.getTime() + h * 3_600_000).toISOString();
const manager: Actor = { displayName: 'Test Manager', role: 'manager' };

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
  const place = { name: 'Isipingo Warehouse', street: '4 Old Main Road', city: 'Durban', province: 'KwaZulu-Natal', postalCode: '4133' };
  return {
    clientId: 'cl-03',
    priority: 'standard',
    collection: { place: { name: 'LRI Depot – Pinetown', street: '48 Shepstone Road', city: 'Pinetown', province: 'KwaZulu-Natal' }, contact: { name: 'N. Dube', phone: '+27 31 555 0210' } },
    delivery: { place, contact: { name: 'Receiving', phone: '031 555 0999' } },
    cargo: { description: 'Paving blocks', quantity: 30, unit: 'pallets', weightKg: 24_000, handling: [] },
    collectionDate: H(24),
    requiredDeliveryBy: H(48),
    ...over,
  };
}

const plan = (orderId: string, quantity: number, over: Partial<TripPlanInput> = {}): TripPlanInput => ({
  stops: [{ orderId, quantity }],
  plannedDepartureAt: H(24),
  estimatedArrivalAt: H(28),
  ...over,
});

describe('clients', () => {
  const input: ClientInput = {
    name: 'Isipingo Tiles',
    status: 'active',
    vatNumber: '4123456789',
    registrationNumber: '2020/123456/07',
    address: { name: 'Showroom', street: '1 Main Road', city: 'Durban', province: 'KwaZulu-Natal', postalCode: '4133' },
    contacts: [{ name: 'Zodwa Hlongwane', phone: '+27 31 555 0400', isPrimary: true }],
  };

  it('creates a client and rejects duplicates and bad tax numbers', () => {
    const { records, ctx } = setup();
    const c = createClient(ctx(), input);
    expect(records.clients).toContain(c);
    expect(errorOf(() => createClient(ctx(), input)).fieldErrors?.name).toMatch(/already exists/);
    const bad = errorOf(() => createClient(ctx(), { ...input, name: 'Other', vatNumber: '123', registrationNumber: '12/3', contacts: [] }));
    expect(Object.keys(bad.fieldErrors!)).toEqual(expect.arrayContaining(['vatNumber', 'registrationNumber', 'contacts']));
  });

  it('blocks new orders for clients on hold', () => {
    const { ctx } = setup();
    expect(errorOf(() => createOrder(ctx(), orderInput({ clientId: 'cl-07' }), 'confirm')).fieldErrors?.clientId).toMatch(/on hold/);
  });
});

describe('transport orders', () => {
  it('validates required fields, dates and dimensions', () => {
    const { ctx } = setup();
    const e = errorOf(() =>
      createOrder(
        ctx(),
        orderInput({
          clientId: '',
          collectionDate: H(-5),
          requiredDeliveryBy: H(-6),
          cargo: { description: '', quantity: 0, unit: 'pallets', handling: [], dimensions: { lengthM: 2, widthM: 0, heightM: 1 } },
          delivery: { place: { name: '', city: '', province: '' }, contact: { name: '', phone: '12' } },
        }),
        'confirm',
      ),
    );
    expect(e.code).toBe('invalid');
    expect(Object.keys(e.fieldErrors!)).toEqual(
      expect.arrayContaining(['clientId', 'collectionDate', 'requiredDeliveryBy', 'cargo.description', 'cargo.quantity', 'delivery.place.name', 'delivery.contact.phone']),
    );
  });

  it('moves draft → confirmed, and rejects a client request with a reason', () => {
    const { ctx, order } = setup();
    const draft = createOrder(ctx(), orderInput(), 'draft');
    expect(draft).toMatchObject({ status: 'draft', reference: 'TO-24100', source: 'manager' });
    confirmOrder(ctx(), draft.id);
    expect(draft.status).toBe('confirmed');

    expect(errorOf(() => cancelOrder(ctx(), 'or-08', ' ')).code).toBe('invalid');
    cancelOrder(ctx(), 'or-08', 'Feed supplier delayed');
    expect(order('or-08')).toMatchObject({ status: 'cancelled', cancellationReason: 'Feed supplier delayed' });
    expect(order('or-08').history.at(-1)?.note).toMatch(/request rejected/i);
  });

  it('won’t cancel an order with trips under way', () => {
    const { ctx } = setup();
    expect(errorOf(() => cancelOrder(ctx(), 'or-01', 'Client changed plans')).code).toBe('not_allowed');
  });

  it('refuses direct edits to critical fields once trips exist, but allows notes', () => {
    const { ctx, order } = setup();
    const o = order('or-07');
    const input: OrderInput = { ...o, cargo: { ...o.cargo, quantity: 30 } };
    expect(errorOf(() => updateOrder(ctx(), o.id, input)).message).toMatch(/amendment/);
    const moved = { ...o, delivery: { ...o.delivery, place: { ...o.delivery.place, name: 'Elsewhere' } } };
    expect(errorOf(() => updateOrder(ctx(), o.id, moved)).message).toMatch(/delivery address.*amendment/i);
    updateOrder(ctx(), o.id, { ...o, internalNotes: 'Call ahead' });
    expect(order('or-07').internalNotes).toBe('Call ahead');
    expect(order('or-07').history.at(-1)?.changes?.[0]).toMatchObject({ label: 'Internal notes', to: 'Call ahead' });
  });
});

describe('trip planning', () => {
  it('splits one order across several trips without over-allocating', () => {
    const { ctx, order, records } = setup();
    const o = createOrder(ctx(), orderInput(), 'confirm');
    const t1 = createTrip(ctx(), plan(o.id, 18));
    expect(order(o.id).status).toBe('scheduled');
    expect(t1.stops[0]).toMatchObject({ quantity: 18, weightKg: 14_400, status: 'pending' });
    expect(errorOf(() => createTrip(ctx(), plan(o.id, 13))).fieldErrors?.['stops.0.quantity']).toMatch(/only 12 pallets/i);
    createTrip(ctx(), plan(o.id, 12, { plannedDepartureAt: H(30), estimatedArrivalAt: H(34) }));
    expect(orderFulfilment(order(o.id), records.trips)).toMatchObject({ ordered: 30, allocatedOpen: 30, unplanned: 0 });
    expect(errorOf(() => createTrip(ctx(), plan(o.id, 1))).fieldErrors?.['stops.0.quantity']).toMatch(/fully planned/);
  });

  it('plans several delivery stops from one collection site and rejects mixed sites', () => {
    const { ctx } = setup();
    const a = createOrder(ctx(), orderInput(), 'confirm');
    const b = createOrder(ctx(), orderInput({ delivery: { place: { name: 'Umlazi Hardware', street: '9 Mangosuthu Highway', city: 'Umlazi', province: 'KwaZulu-Natal' }, contact: { name: 'S. Zungu', phone: '031 555 0888' } } }), 'confirm');
    const trip = createTrip(ctx(), {
      stops: [
        { orderId: a.id, quantity: 10, plannedArrivalAt: H(26) },
        { orderId: b.id, quantity: 5 },
      ],
      plannedDepartureAt: H(24),
      estimatedArrivalAt: H(28),
    });
    expect(trip.stops.map((s) => [s.sequence, s.place.name])).toEqual([[1, 'Isipingo Warehouse'], [2, 'Umlazi Hardware']]);
    const mixed = errorOf(() => createTrip(ctx(), { ...plan(a.id, 1), stops: [{ orderId: a.id, quantity: 1 }, { orderId: 'or-10', quantity: 1 }] }));
    expect(mixed.fieldErrors?.stops).toMatch(/same collection site/);
  });

  it('rejects unconfirmed orders and impossible times', () => {
    const { ctx } = setup();
    const e = errorOf(() => createTrip(ctx(), plan('or-08', 1, { estimatedArrivalAt: H(20) })));
    expect(e.fieldErrors?.['stops.0.orderId']).toMatch(/confirm it first/i);
    expect(e.fieldErrors?.estimatedArrivalAt).toMatch(/after departure/);
  });

  it('only edits planned trips, and cancelling frees the quantity', () => {
    const { ctx, order, trip, records } = setup();
    updateTripPlan(ctx(), 'tr-12', plan('or-07', 15, { plannedDepartureAt: H(20), estimatedArrivalAt: H(33) }));
    expect(orderFulfilment(order('or-07'), records.trips).unplanned).toBe(5);
    expect(errorOf(() => updateTripPlan(ctx(), 'tr-01', plan('or-01', 1))).code).toBe('not_allowed');
    cancelTrip(ctx(), 'tr-12', 'Client postponed the second load');
    expect(trip('tr-12')).toMatchObject({ status: 'cancelled' });
    expect(trip('tr-12').stops.every((s) => s.status === 'cancelled')).toBe(true);
    expect(order('or-07').status).toBe('scheduled'); // tr-07 still carries 20 reels
    expect(errorOf(() => cancelTrip(ctx(), 'tr-01', 'x')).code).toBe('not_allowed');
  });
});

describe('assignment eligibility', () => {
  it('blocks vehicles in maintenance, with expired discs, or already committed', () => {
    const { records, trip } = setup();
    const t = trip('tr-12');
    expect(checkAssignment(records, t, 'vh-15', 'dr-11', now).vehicle.blockers.join()).toMatch(/maintenance/i);
    expect(checkAssignment(records, t, 'vh-18', 'dr-11', now).vehicle.blockers.join()).toMatch(/licence disc has expired/i);
    // vh-08 is dispatched on TRP-1193 (+18 h → +30 h), overlapping +20 h → +33 h.
    expect(checkAssignment(records, t, 'vh-08', 'dr-11', now).vehicle.blockers.join()).toMatch(/TRP-1193/);
    expect(checkAssignment(records, t, 'vh-13', 'dr-11', now).canDispatch).toBe(true);
  });

  it('blocks drivers on leave, without the right licence or PrDP, or double-booked', () => {
    const { records, trip } = setup();
    const t = trip('tr-12');
    expect(checkAssignment(records, t, 'vh-13', 'dr-14', now).driver.blockers.join()).toMatch(/on leave/i);
    expect(checkAssignment(records, t, 'vh-13', 'dr-09', now).driver.blockers.join()).toMatch(/isn’t allowed for a truck tractor/i);
    expect(checkAssignment(records, t, 'vh-13', 'dr-13', now).driver.blockers.join()).toMatch(/PrDP/);
    expect(checkAssignment(records, t, 'vh-13', 'dr-07', now).driver.blockers.join()).toMatch(/TRP-1193/);
  });

  it('blocks overweight loads and warns, rather than guesses, when data is missing', () => {
    const { records, ctx, trip } = setup();
    // 20 reels of TO-24092 weigh 26 000 kg; LRI-009 carries 6 000 kg.
    expect(checkAssignment(records, trip('tr-12'), 'vh-09', 'dr-11', now).vehicle.blockers.join()).toMatch(/exceeds payload/);
    // TO-24095 has no weight; LRI-014 has no recorded payload.
    const t = createTrip(ctx(), { stops: [{ orderId: 'or-09', quantity: 10 }], plannedDepartureAt: H(40), estimatedArrivalAt: H(50) });
    const check = checkAssignment(records, t, 'vh-14', 'dr-11', now);
    expect(check.vehicle.blockers).toEqual([]);
    expect(check.warnings.join(' ')).toMatch(/payload capacity is not recorded/i);
    const known = checkAssignment(records, t, 'vh-10', 'dr-11', now);
    expect(known.warnings.join(' ')).toMatch(/weight not provided for TO-24095/i);
  });
});

describe('dispatch → driver app', () => {
  it('dispatches a planned trip so it appears for the driver, then the driver runs it', () => {
    const { records, ctx, trip, order } = setup();
    expect(tripsForDriver(records.trips, 'dr-11').upcoming).toHaveLength(0);
    expect(errorOf(() => dispatchTrip(ctx(), 'tr-12', { vehicleId: 'vh-08', driverId: 'dr-11', acknowledgedWarnings: true })).code).toBe('not_allowed');
    dispatchTrip(ctx(), 'tr-12', { vehicleId: 'vh-13', driverId: 'dr-11', acknowledgedWarnings: true });
    expect(trip('tr-12')).toMatchObject({ status: 'dispatched', vehicleId: 'vh-13', driverId: 'dr-11' });
    expect(tripsForDriver(records.trips, 'dr-11').upcoming.map((t) => t.reference)).toEqual(['TRP-1195']);
    expect(records.activity.at(-1)).toMatchObject({ type: 'trip_dispatched' });
    expect(errorOf(() => dispatchTrip(ctx(), 'tr-12', { vehicleId: 'vh-13', driverId: 'dr-11', acknowledgedWarnings: true })).code).toBe('conflict');

    const johannes: Actor = { displayName: 'Johannes Botha', role: 'driver', driverId: 'dr-11' };
    const step = (action: Parameters<typeof applyTripAction>[2]) => applyTripAction(records, 'tr-12', action, johannes, now, ctx().newId);
    step({ type: 'accept' });
    step({ type: 'start_loading' });
    expect(order('or-07').status).toBe('in_progress');
    step({ type: 'depart' });
    step({ type: 'arrive' });
    step({ type: 'complete_stop', outcome: 'delivered', quantityDelivered: 20, receivedBy: 'M. Ramaphakela' });
    // Half of TO-24092 delivered; the other 20 reels are still on TRP-1193.
    expect(order('or-07').status).toBe('partially_fulfilled');
  });

  it('requires warnings to be acknowledged', () => {
    const { ctx } = setup();
    const t = createTrip(ctx(), { stops: [{ orderId: 'or-09', quantity: 10 }], plannedDepartureAt: H(40), estimatedArrivalAt: H(50) });
    const e = errorOf(() => dispatchTrip(ctx(), t.id, { vehicleId: 'vh-14', driverId: 'dr-11', acknowledgedWarnings: false }));
    expect(e.message).toMatch(/acknowledge/);
  });

  it('removes a cancelled trip from the driver’s lists', () => {
    const { records, ctx } = setup();
    cancelTrip(ctx(), 'tr-07', 'Vehicle reassigned');
    expect(tripsForDriver(records.trips, 'dr-07').upcoming).toEqual([]);
    expect(records.activity.at(-1)?.message).toMatch(/Musa Gumede no longer assigned/);
  });

  it('raises an alert when a vehicle with dispatched trips goes into maintenance', () => {
    const { records, ctx } = setup();
    expect(errorOf(() => setVehicleStatus(ctx(), 'vh-01', 'maintenance', 'Brakes')).code).toBe('not_allowed');
    setVehicleStatus(ctx(), 'vh-08', 'maintenance', 'Tyre damage');
    expect(records.alerts.at(-1)?.message).toMatch(/TRP-1193/);
  });
});

describe('client access (future portal)', () => {
  const pieter: Principal = { kind: 'client', userId: 'cu-03', organisationId: 'cl-02', role: 'client_requester' };

  it('scopes orders to the user’s organisation and hides internal fields', () => {
    const { records, order } = setup();
    const mine = visibleOrders(pieter, records);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((o) => o.clientId === 'cl-02')).toBe(true);
    const view = toClientShipmentView(pieter, order('or-02'), records.trips);
    expect(JSON.stringify(view)).not.toMatch(/internalNotes|driverId|vehicleId|phone/);
    expect(() => toClientShipmentView(pieter, order('or-01'), records.trips)).toThrow(DomainError);
  });

  it('files client requests for manager review, never straight to dispatch', () => {
    const { records, ctx } = setup();
    const req = submitClientRequest(ctx(), pieter, orderInput({ clientId: 'cl-01' }));
    expect(req).toMatchObject({ status: 'submitted', source: 'client_portal', clientId: 'cl-02', requestedByUserId: 'cu-03' });
    expect(records.trips.some((t) => t.stops.some((s) => s.orderId === req.id))).toBe(false);
    expect(records.activity.at(-1)).toMatchObject({ type: 'order_submitted', actorName: 'Pieter van Wyk', actorRole: 'client' });
    const viewer: Principal = { ...pieter, role: 'client_viewer' };
    expect(() => submitClientRequest(ctx(), viewer, orderInput())).toThrow(/permission/);
  });
});
