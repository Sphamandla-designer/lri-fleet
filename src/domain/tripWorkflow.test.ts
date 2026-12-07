import { createSampleDataset } from '@/data/sampleData';
import { allowedActions, applyTripAction, primaryStep, WorkflowError, type Actor } from './tripWorkflow';

const now = new Date('2026-03-02T10:00:00Z');
const sipho: Actor = { displayName: 'Sipho Ndlovu', role: 'driver', driverId: 'dr-01' };
let seq = 0;
const newId = (p: string) => `${p}-t${seq++}`;

function setup() {
  const db = createSampleDataset(now);
  const trip = (id: string) => db.trips.find((t) => t.id === id)!;
  const act = (id: string, action: Parameters<typeof applyTripAction>[2], actor: Actor = sipho) =>
    applyTripAction(db, id, action, actor, now, newId);
  return { db, trip, act };
}

describe('trip workflow', () => {
  it('offers one primary next step per status', () => {
    const { trip } = setup();
    expect(primaryStep(trip('tr-10'))?.type).toBe('start_loading');
    expect(primaryStep(trip('tr-01'))?.type).toBe('arrive');
    expect(primaryStep(trip('tr-02'))?.type).toBe('resume');
    expect(primaryStep(trip('tr-04'))?.type).toBe('complete_stop');
    expect(primaryStep(trip('tr-07'))?.type).toBe('accept');
    expect(primaryStep(trip('tr-12'))).toBeNull();
    expect(primaryStep(trip('tr-11'))).toBeNull();
    expect(allowedActions(trip('tr-11'))).toEqual([]);
  });

  it('runs a trip from arrival to delivery and frees the vehicle and driver', () => {
    const { db, trip, act } = setup();
    act('tr-01', { type: 'arrive' });
    expect(trip('tr-01')).toMatchObject({ status: 'delivering', progress: 1 });
    act('tr-01', { type: 'complete_stop', outcome: 'delivered', quantityDelivered: 22, receivedBy: '  Thandiwe Mkhize ' });
    const t = trip('tr-01');
    expect(t.status).toBe('completed');
    expect(t.stops[0]!.delivery).toMatchObject({ receivedBy: 'Thandiwe Mkhize', outcome: 'delivered', quantityDelivered: 22 });
    expect(t.stops[0]!.delivery!.evidence.map((e) => [e.kind, e.status])).toEqual([['photo', 'pending_capture'], ['signature', 'pending_capture']]);
    expect(t.statusHistory.at(-1)).toMatchObject({ status: 'completed', byName: 'Sipho Ndlovu', byRole: 'driver' });
    expect(db.orders.find((o) => o.id === 'or-01')?.status).toBe('delivered');
    expect(db.vehicles.find((v) => v.id === 'vh-01')?.status).toBe('available');
    expect(db.drivers.find((d) => d.id === 'dr-01')?.status).toBe('available');
    expect(db.activity.slice(-2).map((a) => a.type)).toEqual(['trip_completed', 'order_delivered']);
  });

  it('only lets the next trip start once the current one is finished', () => {
    const { trip, act } = setup();
    expect(() => act('tr-10', { type: 'start_loading' })).toThrow(/finish your current trip/i);
    act('tr-01', { type: 'arrive' });
    act('tr-01', { type: 'complete_stop', outcome: 'delivered', quantityDelivered: 22, receivedBy: 'T. Mkhize' });
    act('tr-10', { type: 'start_loading' });
    expect(trip('tr-10').status).toBe('loading');
  });

  it('raises a manager alert and moves the ETA when a delay is reported', () => {
    const { db, trip, act } = setup();
    const before = Date.parse(trip('tr-01').estimatedArrivalAt);
    act('tr-01', { type: 'report_delay', reason: 'traffic', minutes: 30 });
    expect(trip('tr-01').status).toBe('delayed');
    expect(Date.parse(trip('tr-01').estimatedArrivalAt) - before).toBe(30 * 60_000);
    // or-01 must arrive within 4 h; ETA was ~1h45 → +30 min is still on time.
    expect(db.alerts.at(-1)).toMatchObject({ severity: 'warning', category: 'trip_delay', related: { id: 'tr-01' } });

    act('tr-01', { type: 'report_delay', reason: 'road_closure', minutes: 180 });
    expect(db.alerts.at(-1)?.severity).toBe('critical');
    act('tr-01', { type: 'resume' });
    expect(trip('tr-01')).toMatchObject({ status: 'in_transit', delay: undefined });
  });

  it('returns a pre-departure delay to loading when cleared', () => {
    const { db, trip, act } = setup();
    const lindiwe: Actor = { displayName: 'Lindiwe Shabalala', role: 'driver', driverId: 'dr-06' };
    act('tr-06', { type: 'report_delay', reason: 'site_delay', minutes: 60 }, lindiwe);
    expect(allowedActions(trip('tr-06'))).not.toContain('arrive');
    act('tr-06', { type: 'resume' }, lindiwe);
    expect(trip('tr-06').status).toBe('loading');
    act('tr-06', { type: 'depart' }, lindiwe);
    expect(trip('tr-06').departedAt).toBe(now.toISOString());
    expect(db.activity.at(-1)?.type).toBe('trip_departed');
  });

  it('only accepts progress ahead of the last report', () => {
    const { trip, act } = setup();
    expect(trip('tr-01').progress).toBe(0.72);
    expect(() => act('tr-01', { type: 'report_progress', progress: 0.5 })).toThrow(WorkflowError);
    act('tr-01', { type: 'report_progress', progress: 0.75 });
    expect(trip('tr-01').progress).toBe(0.75);
    expect(allowedActions(trip('tr-01'))).not.toContain('report_progress');
  });

  it('rejects other drivers, managers, invalid input and out-of-order steps', () => {
    const { act } = setup();
    const code = (fn: () => void) => {
      try {
        fn();
      } catch (e) {
        return (e as WorkflowError).code;
      }
      return 'none';
    };
    expect(code(() => act('tr-02', { type: 'resume' }))).toBe('forbidden');
    expect(code(() => act('tr-01', { type: 'arrive' }, { displayName: 'M', role: 'manager' }))).toBe('forbidden');
    expect(code(() => act('tr-01', { type: 'complete_stop', outcome: 'delivered', quantityDelivered: 22, receivedBy: 'X Y' }))).toBe('conflict');
    expect(code(() => act('tr-12', { type: 'accept' }))).toBe('forbidden');
    expect(code(() => act('tr-01', { type: 'report_delay', reason: 'other', minutes: 30, note: '' }))).toBe('invalid');
    expect(code(() => act('tr-01', { type: 'report_delay', reason: 'traffic', minutes: 45 }))).toBe('invalid');
    expect(code(() => act('missing', { type: 'arrive' }))).toBe('not_found');
  });
});

describe('multi-stop deliveries', () => {
  const ravi: Actor = { displayName: 'Ravi Naidoo', role: 'driver', driverId: 'dr-05' };

  it('keeps the trip open until every stop is delivered or failed', () => {
    const { db, trip, act } = setup();
    // tr-05: stop 1 (TO-24089) already delivered; stop 2 (TO-24088) pending.
    expect(db.orders.find((o) => o.id === 'or-17')?.status).toBe('delivered');
    expect(db.orders.find((o) => o.id === 'or-05')?.status).toBe('in_progress');
    act('tr-05', { type: 'arrive' }, ravi);
    expect(trip('tr-05').stops[1]!.status).toBe('arrived');
    act('tr-05', { type: 'complete_stop', outcome: 'delivered', quantityDelivered: 8, receivedBy: 'E. Coetzee' }, ravi);
    expect(trip('tr-05').status).toBe('completed');
    expect(db.orders.find((o) => o.id === 'or-05')?.status).toBe('delivered');
  });

  it('records a failed stop, alerts the manager and leaves the order for replanning', () => {
    const { db, trip, act } = setup();
    act('tr-05', { type: 'arrive' }, ravi);
    expect(() => act('tr-05', { type: 'complete_stop', outcome: 'failed', quantityDelivered: 0 }, ravi)).toThrow(/why the delivery/i);
    act('tr-05', { type: 'complete_stop', outcome: 'failed', quantityDelivered: 0, failureReason: 'site_closed', notes: 'Gate locked' }, ravi);
    const stop = trip('tr-05').stops[1]!;
    expect(stop).toMatchObject({ status: 'failed', delivery: { outcome: 'failed', failureReason: 'site_closed', quantityDelivered: 0 } });
    expect(trip('tr-05').status).toBe('completed');
    // Nothing delivered for or-05 → back to "confirmed" so it can be planned again.
    expect(db.orders.find((o) => o.id === 'or-05')?.status).toBe('confirmed');
    expect(db.alerts.at(-1)).toMatchObject({ severity: 'critical', category: 'delivery', related: { kind: 'order', id: 'or-05' } });
  });

  it('requires notes and a lower quantity for deliveries with exceptions', () => {
    const { db, act } = setup();
    act('tr-01', { type: 'arrive' });
    expect(() =>
      act('tr-01', { type: 'complete_stop', outcome: 'delivered_with_exceptions', quantityDelivered: 30, receivedBy: 'T. Mkhize', notes: 'Two reels damaged' }),
    ).toThrow(/22 or fewer/);
    act('tr-01', { type: 'complete_stop', outcome: 'delivered_with_exceptions', quantityDelivered: 20, receivedBy: 'T. Mkhize', notes: 'Two reels damaged' });
    expect(db.orders.find((o) => o.id === 'or-01')?.status).toBe('partially_fulfilled');
    expect(db.alerts.at(-1)?.title).toMatch(/short delivery/i);
  });

  it('lets a driver accept a dispatched trip while busy, but not start it', () => {
    const { trip, act } = setup();
    const musa: Actor = { displayName: 'Musa Gumede', role: 'driver', driverId: 'dr-07' };
    act('tr-07', { type: 'accept' }, musa);
    expect(trip('tr-07')).toMatchObject({ status: 'accepted', acceptedAt: now.toISOString() });
    expect(primaryStep(trip('tr-07'))?.type).toBe('start_loading');
  });
});
