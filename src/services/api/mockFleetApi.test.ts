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
