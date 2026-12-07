import { prototypeSettings } from '@/state/prototypeSettings';
import { ApiError } from './errors';
import { createMockFleetApi } from './mockFleetApi';

describe('mock FleetApi', () => {
  it('returns copies, not live references', async () => {
    const api = createMockFleetApi();
    const a = await api.listVehicles();
    a[0]!.status = 'out_of_service';
    const b = await api.listVehicles();
    expect(b[0]!.status).not.toBe('out_of_service');
  });

  it('honours the empty and error scenarios', async () => {
    const api = createMockFleetApi();
    prototypeSettings.set({ scenario: 'empty' });
    expect(await api.listTrips()).toEqual([]);
    prototypeSettings.set({ scenario: 'error' });
    await expect(api.listTrips()).rejects.toBeInstanceOf(ApiError);
  });

  it('acknowledges an alert and records the activity for every role to see', async () => {
    const api = createMockFleetApi();
    const [first] = await api.listAlerts();
    const updated = await api.acknowledgeAlert(first!.id, { displayName: 'Test Manager', role: 'manager' });
    expect(updated.acknowledgedBy).toBe('Test Manager');
    const activity = await api.listActivity({ limit: 1 });
    expect(activity[0]).toMatchObject({ type: 'alert_acknowledged', actorName: 'Test Manager' });
  });

  it('rejects unknown alerts without retrying', async () => {
    const api = createMockFleetApi();
    await expect(api.acknowledgeAlert('nope', { displayName: 'x', role: 'manager' })).rejects.toMatchObject({
      status: 404,
      retryable: false,
    });
  });
});

describe('mock FleetApi trip actions', () => {
  const sipho = { displayName: 'Sipho Ndlovu', role: 'driver' as const, driverId: 'dr-01' };

  it('maps workflow errors to API errors and does not half-apply a failed write', async () => {
    const api = createMockFleetApi();
    await expect(api.performTripAction('tr-02', { type: 'resume' }, sipho)).rejects.toMatchObject({ status: 403, retryable: false });
    await expect(api.performTripAction('tr-01', { type: 'complete_stop', outcome: 'delivered', quantityDelivered: 22, receivedBy: 'X Y' }, sipho)).rejects.toMatchObject({ status: 409 });
    const trip = (await api.listTrips()).find((t) => t.id === 'tr-01')!;
    expect(trip.status).toBe('in_transit');
  });

  it('shares changes between instances through browser storage', async () => {
    const tabA = createMockFleetApi({ persist: true });
    tabA.reset();
    await tabA.performTripAction('tr-01', { type: 'arrive' }, sipho);
    const tabB = createMockFleetApi({ persist: true });
    expect((await tabB.listTrips()).find((t) => t.id === 'tr-01')?.status).toBe('delivering');
  });
});

describe('mock FleetApi operations', () => {
  const manager = { displayName: 'Test Manager', role: 'manager' as const };

  it('creates one order per idempotency key, even when submitted twice', async () => {
    const api = createMockFleetApi();
    const [base] = await api.listOrders();
    const input = {
      clientId: 'cl-03',
      priority: 'standard' as const,
      collection: base!.collection,
      delivery: base!.delivery,
      cargo: { description: 'Bricks', quantity: 10, unit: 'pallets' as const, handling: [] },
      collectionDate: new Date(Date.now() + 86_400_000).toISOString(),
      requiredDeliveryBy: new Date(Date.now() + 2 * 86_400_000).toISOString(),
    };
    const before = (await api.listOrders()).length;
    const [a, b] = await Promise.all([
      api.createOrder(input, 'confirm', manager, { idempotencyKey: 'k1' }),
      api.createOrder(input, 'confirm', manager, { idempotencyKey: 'k1' }),
    ]);
    expect(a.id).toBe(b.id);
    expect((await api.listOrders()).length).toBe(before + 1);
  });

  it('returns field errors for invalid input', async () => {
    const api = createMockFleetApi();
    await expect(api.createClient({ name: '', status: 'active', address: { name: '', city: '', province: '' }, contacts: [] }, manager)).rejects.toMatchObject({
      status: 422,
      fieldErrors: expect.objectContaining({ name: expect.any(String), contacts: expect.any(String) }),
    });
  });

  it('only lets managers run operations', async () => {
    const api = createMockFleetApi();
    await expect(api.cancelTrip('tr-12', 'No longer needed', { displayName: 'Sipho', role: 'driver', driverId: 'dr-01' })).rejects.toMatchObject({ status: 403 });
  });
});
