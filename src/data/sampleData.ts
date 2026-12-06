/**
 * FICTIONAL SAMPLE DATA — for prototype demonstration only.
 *
 * Every company, person, registration, phone number and figure here is
 * invented. None of it represents verified LRI operational data.
 * Timestamps are generated relative to "now" so the demo always looks current.
 */
import type {
  ActivityEvent,
  Client,
  Driver,
  OperationalAlert,
  Place,
  Trip,
  TripStatusChange,
  TransportOrder,
  Vehicle,
} from '@/domain/types';

export interface FleetDataset {
  vehicles: Vehicle[];
  drivers: Driver[];
  clients: Client[];
  orders: TransportOrder[];
  trips: Trip[];
  alerts: OperationalAlert[];
  activity: ActivityEvent[];
}

const PLACES = {
  durbanPort: { name: 'Durban Harbour – Pier 1', city: 'Durban', province: 'KwaZulu-Natal' },
  pinetownDepot: { name: 'LRI Depot – Pinetown', city: 'Pinetown', province: 'KwaZulu-Natal' },
  pmbIndustrial: { name: 'Willowton Industrial', city: 'Pietermaritzburg', province: 'KwaZulu-Natal' },
  richardsBay: { name: 'Alton Industrial Park', city: 'Richards Bay', province: 'KwaZulu-Natal' },
  newcastle: { name: 'Riverside Industrial', city: 'Newcastle', province: 'KwaZulu-Natal' },
  cityDeep: { name: 'City Deep Container Terminal', city: 'Johannesburg', province: 'Gauteng' },
  midrand: { name: 'Midrand Logistics Park', city: 'Midrand', province: 'Gauteng' },
  bloemfontein: { name: 'Hamilton Industrial', city: 'Bloemfontein', province: 'Free State' },
  eastLondon: { name: 'Wilsonia Industrial', city: 'East London', province: 'Eastern Cape' },
  polokwane: { name: 'Ladanna Industrial', city: 'Polokwane', province: 'Limpopo' },
  ladysmith: { name: 'Danskraal Industrial', city: 'Ladysmith', province: 'KwaZulu-Natal' },
} satisfies Record<string, Place>;

export function createSampleDataset(now: Date = new Date()): FleetDataset {
  const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();
  const day = (days: number) => at(days * 24);

  const clients: Client[] = [
    { id: 'cl-01', name: 'Umgeni Paper Converters', contactName: 'Thandiwe Mkhize', contactPhone: '+27 31 555 0141', city: 'Durban' },
    { id: 'cl-02', name: 'Highveld Agri Supplies', contactName: 'Pieter van Wyk', contactPhone: '+27 11 555 0172', city: 'Johannesburg' },
    { id: 'cl-03', name: 'Coastal Building Materials', contactName: 'Ayesha Moodley', contactPhone: '+27 31 555 0188', city: 'Pinetown' },
    { id: 'cl-04', name: 'Karoo Packaging Co.', contactName: 'Lerato Mokoena', contactPhone: '+27 51 555 0119', city: 'Bloemfontein' },
    { id: 'cl-05', name: 'Msunduzi Beverages', contactName: 'Sibusiso Dlamini', contactPhone: '+27 33 555 0164', city: 'Pietermaritzburg' },
    { id: 'cl-06', name: 'Tugela Steel Fabricators', contactName: 'Johan Pretorius', contactPhone: '+27 36 555 0133', city: 'Ladysmith' },
  ];

  const drivers: Driver[] = [
    { id: 'dr-01', firstName: 'Sipho', lastName: 'Ndlovu', phone: '+27 82 555 0101', licenceCode: 'EC', licenceExpiry: day(410), pdpExpiry: day(120), status: 'on_trip', assignedVehicleId: 'vh-01' },
    { id: 'dr-02', firstName: 'Bongani', lastName: 'Zulu', phone: '+27 83 555 0102', licenceCode: 'EC', licenceExpiry: day(290), pdpExpiry: day(9), status: 'on_trip', assignedVehicleId: 'vh-02' },
    { id: 'dr-03', firstName: 'Nomvula', lastName: 'Khumalo', phone: '+27 72 555 0103', licenceCode: 'EC', licenceExpiry: day(530), pdpExpiry: day(240), status: 'on_trip', assignedVehicleId: 'vh-03' },
    { id: 'dr-04', firstName: 'Themba', lastName: 'Mthembu', phone: '+27 84 555 0104', licenceCode: 'EC1', licenceExpiry: day(150), pdpExpiry: day(150), status: 'on_trip', assignedVehicleId: 'vh-04' },
    { id: 'dr-05', firstName: 'Ravi', lastName: 'Naidoo', phone: '+27 82 555 0105', licenceCode: 'C1', licenceExpiry: day(700), pdpExpiry: day(300), status: 'on_trip', assignedVehicleId: 'vh-05' },
    { id: 'dr-06', firstName: 'Lindiwe', lastName: 'Shabalala', phone: '+27 76 555 0106', licenceCode: 'EC', licenceExpiry: day(380), pdpExpiry: day(200), status: 'on_trip', assignedVehicleId: 'vh-06' },
    { id: 'dr-07', firstName: 'Musa', lastName: 'Gumede', phone: '+27 71 555 0107', licenceCode: 'EC', licenceExpiry: day(90), pdpExpiry: day(180), status: 'available' },
    { id: 'dr-08', firstName: 'Andile', lastName: 'Cele', phone: '+27 73 555 0108', licenceCode: 'EC1', licenceExpiry: day(620), pdpExpiry: day(410), status: 'available' },
    { id: 'dr-09', firstName: 'Kagiso', lastName: 'Molefe', phone: '+27 79 555 0109', licenceCode: 'C1', licenceExpiry: day(240), pdpExpiry: day(60), status: 'available' },
    { id: 'dr-10', firstName: 'Zanele', lastName: 'Mabaso', phone: '+27 81 555 0110', licenceCode: 'EC', licenceExpiry: day(300), pdpExpiry: day(220), status: 'available' },
    { id: 'dr-11', firstName: 'Johannes', lastName: 'Botha', phone: '+27 82 555 0111', licenceCode: 'EC', licenceExpiry: day(450), pdpExpiry: day(330), status: 'available' },
    { id: 'dr-12', firstName: 'Mandla', lastName: 'Ngcobo', phone: '+27 83 555 0112', licenceCode: 'EC', licenceExpiry: day(510), pdpExpiry: day(260), status: 'off_duty' },
    { id: 'dr-13', firstName: 'Priya', lastName: 'Pillay', phone: '+27 84 555 0113', licenceCode: 'B', licenceExpiry: day(800), pdpExpiry: day(390), status: 'off_duty' },
    { id: 'dr-14', firstName: 'Xolani', lastName: 'Majola', phone: '+27 72 555 0114', licenceCode: 'EC', licenceExpiry: day(200), pdpExpiry: day(140), status: 'on_leave' },
  ];

  const v = (
    n: number,
    registration: string,
    type: Vehicle['type'],
    make: string,
    model: string,
    year: number,
    payloadCapacityKg: number,
    status: Vehicle['status'],
    odometerKm: number,
    nextServiceDueKm: number,
    licenceDays: number,
    assignedDriverId?: string,
  ): Vehicle => ({
    id: `vh-${String(n).padStart(2, '0')}`,
    fleetNumber: `LRI-${String(n).padStart(3, '0')}`,
    registration,
    type,
    make,
    model,
    year,
    payloadCapacityKg,
    status,
    odometerKm,
    nextServiceDueKm,
    licenceDiscExpiry: day(licenceDays),
    assignedDriverId,
  });

  const vehicles: Vehicle[] = [
    v(1, 'ND 412-735', 'truck_tractor', 'Volvo', 'FH 440', 2021, 34000, 'on_trip', 412_300, 420_000, 210, 'dr-01'),
    v(2, 'ND 418-226', 'truck_tractor', 'Scania', 'R 460', 2020, 34000, 'on_trip', 538_900, 540_000, 95, 'dr-02'),
    v(3, 'NP 220-641', 'truck_tractor', 'Mercedes-Benz', 'Actros 2645', 2022, 34000, 'on_trip', 288_150, 300_000, 300, 'dr-03'),
    v(4, 'ND 507-318', 'rigid_truck', 'Isuzu', 'FVZ 1400', 2019, 9000, 'on_trip', 341_700, 350_000, 40, 'dr-04'),
    v(5, 'NU 133-902', 'rigid_truck', 'Hino', '500 1627', 2021, 8500, 'on_trip', 199_420, 210_000, 160, 'dr-05'),
    v(6, 'ND 611-084', 'truck_tractor', 'Volvo', 'FH 440', 2022, 34000, 'on_trip', 251_600, 260_000, 250, 'dr-06'),
    v(7, 'ND 612-559', 'truck_tractor', 'Scania', 'G 410', 2019, 34000, 'available', 602_100, 610_000, 18),
    v(8, 'NP 304-771', 'truck_tractor', 'Mercedes-Benz', 'Actros 2645', 2023, 34000, 'available', 98_400, 120_000, 330),
    v(9, 'ND 488-310', 'rigid_truck', 'Isuzu', 'FTR 850', 2020, 6000, 'available', 276_800, 280_000, 120),
    v(10, 'ND 701-422', 'rigid_truck', 'UD Trucks', 'Croner PKE 250', 2021, 8000, 'available', 188_300, 200_000, 205),
    v(11, 'NU 219-655', 'light_delivery', 'Toyota', 'Hilux 2.4 GD-6', 2022, 1000, 'available', 121_500, 130_000, 275),
    v(12, 'ND 733-190', 'light_delivery', 'Isuzu', 'D-Max 1.9', 2023, 1100, 'available', 54_200, 60_000, 340),
    v(13, 'ND 745-863', 'truck_tractor', 'Volvo', 'FH 480', 2023, 34000, 'available', 142_900, 150_000, 300),
    v(14, 'NP 377-028', 'rigid_truck', 'Hino', '300 815', 2020, 4000, 'available', 230_100, 240_000, 110),
    v(15, 'ND 390-547', 'truck_tractor', 'Scania', 'R 460', 2018, 34000, 'maintenance', 715_600, 715_000, 60),
    v(16, 'ND 529-914', 'rigid_truck', 'Isuzu', 'FVZ 1400', 2018, 9000, 'maintenance', 455_300, 460_000, 75),
    v(17, 'NU 168-233', 'light_delivery', 'Toyota', 'Hilux 2.4 GD-6', 2019, 1000, 'maintenance', 245_700, 250_000, 190),
    v(18, 'ND 266-405', 'truck_tractor', 'Mercedes-Benz', 'Actros 2645', 2017, 34000, 'out_of_service', 802_400, 805_000, -3),
  ];

  const orders: TransportOrder[] = [
    // Dispatched / in progress
    { id: 'or-01', reference: 'TO-24081', clientId: 'cl-01', status: 'in_progress', priority: 'standard', cargoDescription: 'Paper reels, 22 units', weightKg: 28_500, pickup: PLACES.durbanPort, dropoff: PLACES.cityDeep, requestedPickupAt: at(-7), requestedDeliveryBy: at(4), createdAt: at(-30), tripId: 'tr-01' },
    { id: 'or-02', reference: 'TO-24083', clientId: 'cl-02', status: 'in_progress', priority: 'urgent', cargoDescription: 'Fertiliser, 30 bulk bags', weightKg: 30_000, pickup: PLACES.richardsBay, dropoff: PLACES.bloemfontein, requestedPickupAt: at(-9), requestedDeliveryBy: at(3), createdAt: at(-28), tripId: 'tr-02' },
    { id: 'or-03', reference: 'TO-24085', clientId: 'cl-06', status: 'in_progress', priority: 'standard', cargoDescription: 'Structural steel sections', weightKg: 31_200, pickup: PLACES.ladysmith, dropoff: PLACES.midrand, requestedPickupAt: at(-4), requestedDeliveryBy: at(5), createdAt: at(-26), tripId: 'tr-03' },
    { id: 'or-04', reference: 'TO-24086', clientId: 'cl-03', status: 'in_progress', priority: 'standard', cargoDescription: 'Palletised cement, 18 pallets', weightKg: 8_400, pickup: PLACES.pinetownDepot, dropoff: PLACES.pmbIndustrial, requestedPickupAt: at(-2), requestedDeliveryBy: at(1), createdAt: at(-20), tripId: 'tr-04' },
    { id: 'or-05', reference: 'TO-24088', clientId: 'cl-05', status: 'in_progress', priority: 'standard', cargoDescription: 'Beverage cases, 14 pallets', weightKg: 7_900, pickup: PLACES.pmbIndustrial, dropoff: PLACES.newcastle, requestedPickupAt: at(-1), requestedDeliveryBy: at(6), createdAt: at(-18), tripId: 'tr-05' },
    { id: 'or-06', reference: 'TO-24090', clientId: 'cl-04', status: 'in_progress', priority: 'urgent', cargoDescription: 'Corrugated packaging, 26 pallets', weightKg: 18_600, pickup: PLACES.bloemfontein, dropoff: PLACES.durbanPort, requestedPickupAt: at(-0.5), requestedDeliveryBy: at(10), createdAt: at(-16), tripId: 'tr-06' },
    // Scheduled
    { id: 'or-07', reference: 'TO-24092', clientId: 'cl-01', status: 'scheduled', priority: 'standard', cargoDescription: 'Paper reels, 20 units', weightKg: 26_000, pickup: PLACES.durbanPort, dropoff: PLACES.polokwane, requestedPickupAt: at(14), requestedDeliveryBy: at(34), createdAt: at(-10), tripId: 'tr-07' },
    // Pending — awaiting dispatch
    { id: 'or-08', reference: 'TO-24094', clientId: 'cl-02', status: 'pending', priority: 'urgent', cargoDescription: 'Animal feed, 24 pallets', weightKg: 22_800, pickup: PLACES.cityDeep, dropoff: PLACES.richardsBay, requestedPickupAt: at(6), requestedDeliveryBy: at(22), createdAt: at(-5) },
    { id: 'or-09', reference: 'TO-24095', clientId: 'cl-03', status: 'pending', priority: 'standard', cargoDescription: 'Roof sheeting bundles', weightKg: 12_400, pickup: PLACES.pinetownDepot, dropoff: PLACES.eastLondon, requestedPickupAt: at(20), requestedDeliveryBy: at(44), createdAt: at(-4) },
    { id: 'or-10', reference: 'TO-24096', clientId: 'cl-05', status: 'pending', priority: 'standard', cargoDescription: 'Empty returnable crates', weightKg: 3_200, pickup: PLACES.newcastle, dropoff: PLACES.pmbIndustrial, requestedPickupAt: at(26), requestedDeliveryBy: at(32), createdAt: at(-3) },
    { id: 'or-11', reference: 'TO-24097', clientId: 'cl-06', status: 'pending', priority: 'urgent', cargoDescription: 'Steel coil, 4 units', weightKg: 29_000, pickup: PLACES.richardsBay, dropoff: PLACES.ladysmith, requestedPickupAt: at(8), requestedDeliveryBy: at(18), createdAt: at(-1.5) },
    { id: 'or-12', reference: 'TO-24098', clientId: 'cl-04', status: 'pending', priority: 'standard', cargoDescription: 'Shrink-wrap film rolls', weightKg: 6_100, pickup: PLACES.bloemfontein, dropoff: PLACES.midrand, requestedPickupAt: at(30), requestedDeliveryBy: at(48), createdAt: at(-0.8) },
    // Completed
    { id: 'or-13', reference: 'TO-24074', clientId: 'cl-03', status: 'delivered', priority: 'standard', cargoDescription: 'Bricks, 20 pallets', weightKg: 9_000, pickup: PLACES.pinetownDepot, dropoff: PLACES.ladysmith, requestedPickupAt: at(-30), requestedDeliveryBy: at(-22), createdAt: at(-60), tripId: 'tr-08' },
    { id: 'or-15', reference: 'TO-24093', clientId: 'cl-02', status: 'scheduled', priority: 'standard', cargoDescription: 'Maize meal, 28 pallets', weightKg: 25_200, pickup: PLACES.cityDeep, dropoff: PLACES.durbanPort, requestedPickupAt: at(10), requestedDeliveryBy: at(26), createdAt: at(-8), tripId: 'tr-10' },
    { id: 'or-16', reference: 'TO-24071', clientId: 'cl-06', status: 'delivered', priority: 'standard', cargoDescription: 'Steel plate, 12 bundles', weightKg: 27_400, pickup: PLACES.durbanPort, dropoff: PLACES.richardsBay, requestedPickupAt: at(-52), requestedDeliveryBy: at(-44), createdAt: at(-80), tripId: 'tr-11' },
    { id: 'or-14', reference: 'TO-24077', clientId: 'cl-01', status: 'delivered', priority: 'standard', cargoDescription: 'Paper reels, 18 units', weightKg: 24_000, pickup: PLACES.durbanPort, dropoff: PLACES.midrand, requestedPickupAt: at(-34), requestedDeliveryBy: at(-20), createdAt: at(-58), tripId: 'tr-09' },
  ];

  const trip = (
    n: number,
    ref: string,
    orderId: string,
    vehicleId: string,
    driverId: string,
    status: Trip['status'],
    origin: Place,
    destination: Place,
    departedH: number | undefined,
    etaH: number,
    distanceKm: number,
    progress: number,
    lastUpdateH: number,
  ): Trip => ({
    id: `tr-${String(n).padStart(2, '0')}`,
    reference: ref,
    orderIds: [orderId],
    vehicleId,
    driverId,
    status,
    origin,
    destination,
    plannedDepartureAt: at(departedH ?? etaH - 8),
    departedAt: departedH !== undefined ? at(departedH) : undefined,
    estimatedArrivalAt: at(etaH),
    arrivedAt: status === 'completed' ? at(etaH) : undefined,
    distanceKm,
    progress,
    lastStatusUpdateAt: at(lastUpdateH),
    statusHistory: [],
  });

  const trips: Trip[] = [
    trip(1, 'TRP-1187', 'or-01', 'vh-01', 'dr-01', 'in_transit', PLACES.durbanPort, PLACES.cityDeep, -6.5, 1.75, 568, 0.72, -0.4),
    trip(2, 'TRP-1188', 'or-02', 'vh-02', 'dr-02', 'delayed', PLACES.richardsBay, PLACES.bloemfontein, -8.5, 4.5, 690, 0.55, -0.9),
    trip(3, 'TRP-1189', 'or-03', 'vh-03', 'dr-03', 'in_transit', PLACES.ladysmith, PLACES.midrand, -3.8, 1.5, 365, 0.61, -0.25),
    trip(4, 'TRP-1190', 'or-04', 'vh-04', 'dr-04', 'delivering', PLACES.pinetownDepot, PLACES.pmbIndustrial, -1.6, 0.25, 72, 1, -0.1),
    trip(5, 'TRP-1191', 'or-05', 'vh-05', 'dr-05', 'in_transit', PLACES.pmbIndustrial, PLACES.newcastle, -0.9, 2.2, 255, 0.3, -0.2),
    trip(6, 'TRP-1192', 'or-06', 'vh-06', 'dr-06', 'loading', PLACES.bloemfontein, PLACES.durbanPort, undefined, 8.5, 630, 0, -0.3),
    trip(7, 'TRP-1193', 'or-07', 'vh-08', 'dr-07', 'planned', PLACES.durbanPort, PLACES.polokwane, undefined, 26, 840, 0, -10),
    trip(8, 'TRP-1181', 'or-13', 'vh-09', 'dr-08', 'completed', PLACES.pinetownDepot, PLACES.ladysmith, -27, -22.5, 232, 1, -22.5),
    trip(9, 'TRP-1183', 'or-14', 'vh-13', 'dr-10', 'completed', PLACES.durbanPort, PLACES.midrand, -30, -21, 590, 1, -21),
    trip(10, 'TRP-1194', 'or-15', 'vh-01', 'dr-01', 'planned', PLACES.cityDeep, PLACES.durbanPort, undefined, 22, 568, 0, -8),
    trip(11, 'TRP-1179', 'or-16', 'vh-01', 'dr-01', 'completed', PLACES.durbanPort, PLACES.richardsBay, -51, -47.5, 180, 1, -47.5),
  ];
  // A loading trip has not departed; keep plannedDeparture close to now.
  trips[5]!.plannedDepartureAt = at(0.5);
  // Next trip for the demo driver departs the morning after their current one.
  trips[9]!.plannedDepartureAt = at(14);
  trips[3]!.arrivedAt = at(-0.1);

  // Delay currently reported on TRP-1188.
  trips[1]!.delay = { reason: 'road_closure', minutes: 130, note: 'N3 closed near Harrismith', reportedAt: at(-0.9) };

  const driverName = (id: string) => {
    const d = drivers.find((x) => x.id === id);
    return d ? `${d.firstName} ${d.lastName}` : 'Driver';
  };
  const DELIVERED_TO: Record<string, string> = { 'tr-08': 'N. Pillay', 'tr-09': 'K. Sithole', 'tr-11': 'M. Ferreira' };
  for (const t of trips) t.statusHistory = buildHistory(t, driverName(t.driverId));
  for (const t of trips) {
    if (t.status === 'completed') {
      const receivedBy = DELIVERED_TO[t.id] ?? 'Site receiving clerk';
      t.delivery = { receivedBy, confirmedAt: t.statusHistory.at(-1)!.at };
      t.statusHistory.at(-1)!.note = `Received by ${receivedBy}`;
    }
  }

  const alerts: OperationalAlert[] = [
    { id: 'al-01', severity: 'critical', category: 'trip_delay', title: 'Trip TRP-1188 running late', message: 'Driver reported a road closure near Harrismith. Revised ETA is 2 h 10 min after the requested delivery time.', createdAt: at(-0.9), related: { kind: 'trip', id: 'tr-02' } },
    { id: 'al-02', severity: 'critical', category: 'compliance', title: 'Licence disc expired — LRI-018', message: 'Vehicle ND 266-405 has an expired licence disc and must not be dispatched.', createdAt: at(-3), related: { kind: 'vehicle', id: 'vh-18' } },
    { id: 'al-03', severity: 'warning', category: 'vehicle_maintenance', title: 'Service overdue — LRI-015', message: 'Odometer has passed the scheduled service interval by 600 km.', createdAt: at(-5), related: { kind: 'vehicle', id: 'vh-15' } },
    { id: 'al-04', severity: 'warning', category: 'driver', title: 'PrDP expiring — Bongani Zulu', message: 'Professional driving permit expires in 9 days.', createdAt: at(-7), related: { kind: 'driver', id: 'dr-02' } },
    { id: 'al-05', severity: 'warning', category: 'order', title: '2 urgent orders awaiting dispatch', message: 'TO-24094 and TO-24097 have pickups within the next 8 hours and no vehicle assigned.', createdAt: at(-1.2), related: { kind: 'order', id: 'or-11' } },
    { id: 'al-06', severity: 'info', category: 'compliance', title: 'Licence disc renewal due — LRI-007', message: 'Licence disc for ND 612-559 expires in 18 days.', createdAt: at(-20), related: { kind: 'vehicle', id: 'vh-07' } },
  ];

  const activity: ActivityEvent[] = [
    { id: 'ac-01', type: 'trip_departed', message: 'TRP-1192 started loading at Hamilton Industrial, Bloemfontein', actorName: 'Lindiwe Shabalala', actorRole: 'driver', occurredAt: at(-0.3), related: { kind: 'trip', id: 'tr-06' } },
    { id: 'ac-02', type: 'order_created', message: 'Order TO-24098 created for Karoo Packaging Co.', actorName: 'Operations desk', actorRole: 'manager', occurredAt: at(-0.8), related: { kind: 'order', id: 'or-12' } },
    { id: 'ac-03', type: 'trip_delayed', message: 'TRP-1188 marked delayed — road closure reported', actorName: 'Bongani Zulu', actorRole: 'driver', occurredAt: at(-0.9), related: { kind: 'trip', id: 'tr-02' } },
    { id: 'ac-04', type: 'trip_departed', message: 'TRP-1191 departed Willowton Industrial, Pietermaritzburg', actorName: 'Ravi Naidoo', actorRole: 'driver', occurredAt: at(-0.9), related: { kind: 'trip', id: 'tr-05' } },
    { id: 'ac-05', type: 'order_created', message: 'Urgent order TO-24097 created for Tugela Steel Fabricators', actorName: 'Operations desk', actorRole: 'manager', occurredAt: at(-1.5), related: { kind: 'order', id: 'or-11' } },
    { id: 'ac-06', type: 'trip_departed', message: 'TRP-1190 departed LRI Depot – Pinetown', actorName: 'Themba Mthembu', actorRole: 'driver', occurredAt: at(-1.6), related: { kind: 'trip', id: 'tr-04' } },
    { id: 'ac-07', type: 'vehicle_status_changed', message: 'LRI-016 booked into maintenance — brake inspection', actorName: 'Workshop', actorRole: 'system', occurredAt: at(-2.5), related: { kind: 'vehicle', id: 'vh-16' } },
    { id: 'ac-08', type: 'trip_departed', message: 'TRP-1189 departed Danskraal Industrial, Ladysmith', actorName: 'Nomvula Khumalo', actorRole: 'driver', occurredAt: at(-3.8), related: { kind: 'trip', id: 'tr-03' } },
    { id: 'ac-09', type: 'trip_dispatched', message: 'TRP-1193 scheduled for tomorrow — Durban to Polokwane', actorName: 'Operations desk', actorRole: 'manager', occurredAt: at(-10), related: { kind: 'trip', id: 'tr-07' } },
    { id: 'ac-10', type: 'trip_completed', message: 'TRP-1183 delivered at Midrand Logistics Park', actorName: 'Zanele Mabaso', actorRole: 'driver', occurredAt: at(-21), related: { kind: 'trip', id: 'tr-09' } },
  ];

  return { vehicles, drivers, clients, orders, trips, alerts, activity };
}

/** Plausible status timeline for a sample trip. */
function buildHistory(t: Trip, driver: string): TripStatusChange[] {
  const h: TripStatusChange[] = [];
  const shift = (iso: string, hours: number) => new Date(Date.parse(iso) + hours * 3_600_000).toISOString();
  const add = (status: TripStatusChange['status'], at: string, byDriver = true, note?: string) =>
    h.push({ status, at, byName: byDriver ? driver : 'Operations desk', byRole: byDriver ? 'driver' : 'manager', note });

  const dispatchedAt = shift(t.departedAt ?? t.plannedDepartureAt, -10);
  add('planned', dispatchedAt, false, 'Dispatched');
  if (t.status === 'planned') return h;
  add('loading', t.departedAt ? shift(t.departedAt, -1) : t.lastStatusUpdateAt);
  if (!t.departedAt) return h;
  add('in_transit', t.departedAt);
  if (t.status === 'delayed') add('delayed', t.lastStatusUpdateAt, true, 'Road closure · +130 min · N3 closed near Harrismith');
  if (t.status === 'delivering' || t.status === 'completed') add('delivering', t.arrivedAt!);
  if (t.status === 'completed') add('completed', shift(t.arrivedAt!, 0.6));
  return h;
}
