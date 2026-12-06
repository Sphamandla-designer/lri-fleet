import { createSampleDataset } from '@/data/sampleData';
import { buildDashboardSummary, openAlerts, sortActiveTrips } from './selectors';

describe('dashboard selectors', () => {
  const data = createSampleDataset(new Date('2026-03-02T10:00:00Z'));

  it('derives the headline figures from the shared records', () => {
    const s = buildDashboardSummary(data);
    expect(s.totalVehicles).toBe(data.vehicles.length);
    expect(Object.values(s.vehiclesByStatus).reduce((a, b) => a + b, 0)).toBe(s.totalVehicles);
    expect(s.activeTrips).toBe(6);
    expect(s.delayedTrips).toBe(1);
    expect(s.pendingOrders).toBe(5);
    expect(s.urgentPendingOrders).toBe(2);
  });

  it('keeps vehicle status consistent with active trips', () => {
    const active = sortActiveTrips(data.trips);
    for (const trip of active) {
      const vehicle = data.vehicles.find((v) => v.id === trip.vehicleId);
      expect(vehicle?.status).toBe('on_trip');
    }
  });

  it('sorts delayed trips first', () => {
    expect(sortActiveTrips(data.trips)[0]?.status).toBe('delayed');
  });

  it('orders open alerts by severity and hides acknowledged ones', () => {
    const alerts = structuredClone(data.alerts);
    alerts[0]!.acknowledgedAt = new Date().toISOString();
    const open = openAlerts(alerts);
    expect(open).toHaveLength(alerts.length - 1);
    const ranks = open.map((a) => ({ critical: 0, warning: 1, info: 2 })[a.severity]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('handles an empty fleet', () => {
    const s = buildDashboardSummary({ vehicles: [], trips: [], orders: [], alerts: [] });
    expect(s).toMatchObject({ totalVehicles: 0, activeTrips: 0, pendingOrders: 0, openAlerts: 0 });
  });

  it('references only records that exist', () => {
    const ids = new Set([...data.vehicles, ...data.drivers, ...data.clients, ...data.orders, ...data.trips].map((r) => r.id));
    for (const t of data.trips) {
      expect(ids.has(t.vehicleId) && ids.has(t.driverId)).toBe(true);
      t.orderIds.forEach((o) => expect(ids.has(o)).toBe(true));
    }
    for (const o of data.orders) expect(ids.has(o.clientId)).toBe(true);
    for (const a of data.alerts) if (a.related) expect(ids.has(a.related.id)).toBe(true);
  });
});
