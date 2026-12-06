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
    expect(primaryStep(trip('tr-04'))?.type).toBe('complete');
    expect(primaryStep(trip('tr-11'))).toBeNull();
    expect(allowedActions(trip('tr-11'))).toEqual([]);
  });

  it('runs a trip from arrival to delivery and frees the vehicle and driver', () => {
    const { db, trip, act } = setup();
    act('tr-01', { type: 'arrive' });
    expect(trip('tr-01')).toMatchObject({ status: 'delivering', progress: 1 });
    act('tr-01', { type: 'complete', receivedBy: '  Thandiwe Mkhize ' });
    const t = trip('tr-01');
    expect(t.status).toBe('completed');
    expect(t.delivery?.receivedBy).toBe('Thandiwe Mkhize');
    expect(t.statusHistory.at(-1)).toMatchObject({ status: 'completed', byName: 'Sipho Ndlovu', byRole: 'driver' });
    expect(db.orders.find((o) => o.id === 'or-01')?.status).toBe('delivered');
    expect(db.vehicles.find((v) => v.id === 'vh-01')?.status).toBe('available');
    expect(db.drivers.find((d) => d.id === 'dr-01')?.status).toBe('available');
    expect(db.activity.at(-1)).toMatchObject({ type: 'trip_completed', actorRole: 'driver' });
  });

  it('only lets the next trip start once the current one is finished', () => {
    const { trip, act } = setup();
    expect(() => act('tr-10', { type: 'start_loading' })).toThrow(/finish your current trip/i);
    act('tr-01', { type: 'arrive' });
    act('tr-01', { type: 'complete', receivedBy: 'T. Mkhize' });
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
    expect(code(() => act('tr-01', { type: 'complete', receivedBy: 'X' }))).toBe('conflict');
    expect(code(() => act('tr-01', { type: 'report_delay', reason: 'other', minutes: 30, note: '' }))).toBe('invalid');
    expect(code(() => act('tr-01', { type: 'report_delay', reason: 'traffic', minutes: 45 }))).toBe('invalid');
    expect(code(() => act('missing', { type: 'arrive' }))).toBe('not_found');
  });
});
