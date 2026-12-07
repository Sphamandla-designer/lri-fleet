/**
 * FICTIONAL SAMPLE DATA — for prototype demonstration only.
 *
 * Every company, person, address, registration, phone number, e-mail and
 * figure here is invented. None of it represents verified LRI operational
 * data. Timestamps are generated relative to "now" so the demo always looks
 * current. Order statuses are derived from the trips, exactly as the live
 * rules do, so the sample can't contradict itself.
 */
import { deriveOrderStatus } from '@/domain/orders';
import { DEFAULT_COMPLIANCE } from '@/domain/compliance';
import { referenceOf, type FleetRecords } from '@/domain/records';
import type {
  ActivityEvent,
  Cargo,
  Client,
  ClientUser,
  Contact,
  DeliveryRecord,
  Driver,
  OperationalAlert,
  Place,
  Trip,
  TripStatusChange,
  TripStop,
  TransportOrder,
  Vehicle,
} from '@/domain/types';

export type FleetDataset = FleetRecords;

const PLACES = {
  durbanPort: { name: 'Durban Harbour – Pier 1', street: '12 Wharf Access Road', suburb: 'Maydon Wharf', city: 'Durban', province: 'KwaZulu-Natal', postalCode: '4001' },
  pinetownDepot: { name: 'LRI Depot – Pinetown', street: '48 Shepstone Road', suburb: 'New Germany', city: 'Pinetown', province: 'KwaZulu-Natal', postalCode: '3610' },
  pmbIndustrial: { name: 'Willowton Industrial', street: '7 Mkondeni Road', suburb: 'Willowton', city: 'Pietermaritzburg', province: 'KwaZulu-Natal', postalCode: '3201' },
  richardsBay: { name: 'Alton Industrial Park', street: '3 Alumina Allee', suburb: 'Alton', city: 'Richards Bay', province: 'KwaZulu-Natal', postalCode: '3900' },
  newcastle: { name: 'Riverside Industrial', street: '19 Riverside Drive', city: 'Newcastle', province: 'KwaZulu-Natal', postalCode: '2940' },
  cityDeep: { name: 'City Deep Container Terminal', street: '1 Rosherville Road', suburb: 'City Deep', city: 'Johannesburg', province: 'Gauteng', postalCode: '2049' },
  midrand: { name: 'Midrand Logistics Park', street: '22 Bridal Veil Road', suburb: 'Clayville', city: 'Midrand', province: 'Gauteng', postalCode: '1685' },
  bloemfontein: { name: 'Hamilton Industrial', street: '5 Union Street', suburb: 'Hamilton', city: 'Bloemfontein', province: 'Free State', postalCode: '9301' },
  eastLondon: { name: 'Wilsonia Industrial', street: '31 Bowls Road', suburb: 'Wilsonia', city: 'East London', province: 'Eastern Cape', postalCode: '5247' },
  polokwane: { name: 'Ladanna Industrial', street: '9 Nikkel Street', suburb: 'Ladanna', city: 'Polokwane', province: 'Limpopo', postalCode: '0699' },
  ladysmith: { name: 'Danskraal Industrial', street: '14 Forbes Street', suburb: 'Danskraal', city: 'Ladysmith', province: 'KwaZulu-Natal', postalCode: '3370' },
} satisfies Record<string, Place>;

type PlaceKey = keyof typeof PLACES;

/** Receiving / dispatch contacts per site (fictional). */
const SITE_CONTACT: Record<PlaceKey, Contact> = {
  durbanPort: { name: 'Gate control – Pier 1', phone: '+27 31 555 0200' },
  pinetownDepot: { name: 'Nokuthula Dube', phone: '+27 31 555 0210' },
  pmbIndustrial: { name: 'Kevin Govender', phone: '+27 33 555 0220' },
  richardsBay: { name: 'Sanele Mthethwa', phone: '+27 35 555 0230' },
  newcastle: { name: 'Elsabé Coetzee', phone: '+27 34 555 0240' },
  cityDeep: { name: 'Terminal bookings desk', phone: '+27 11 555 0250' },
  midrand: { name: 'Tshepo Maseko', phone: '+27 11 555 0260' },
  bloemfontein: { name: 'Marelize Venter', phone: '+27 51 555 0270' },
  eastLondon: { name: 'Lwazi Ntshona', phone: '+27 43 555 0280' },
  polokwane: { name: 'Mpho Ramaphakela', phone: '+27 15 555 0290' },
  ladysmith: { name: 'Riaan du Toit', phone: '+27 36 555 0300' },
};

const OPS = 'Operations desk';

export function createSampleDataset(now: Date = new Date()): FleetDataset {
  const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();
  const day = (days: number) => at(days * 24);

  /* ---------------------------------------------------------------- */
  /* Clients and (future) portal users                                  */
  /* ---------------------------------------------------------------- */

  const client = (
    n: number,
    name: string,
    legalName: string,
    registrationNumber: string | undefined,
    vatNumber: string | undefined,
    industry: string,
    address: Place,
    contacts: Omit<Client['contacts'][number], 'id'>[],
    extra: Partial<Client> = {},
  ): Client => ({
    id: `cl-0${n}`,
    name,
    legalName,
    registrationNumber,
    vatNumber,
    industry,
    status: 'active',
    address,
    contacts: contacts.map((c, i) => ({ ...c, id: `cc-${n}${i + 1}` })),
    createdAt: day(-400 + n * 30),
    updatedAt: day(-20 + n),
    ...extra,
  });

  const clients: Client[] = [
    client(1, 'Umgeni Paper Converters', 'Umgeni Paper Converters (Pty) Ltd', '2009/018422/07', '4120184229', 'Paper & packaging',
      { name: 'Head office', street: '61 Umgeni Road', suburb: 'Springfield', city: 'Durban', province: 'KwaZulu-Natal', postalCode: '4091' },
      [
        { name: 'Thandiwe Mkhize', role: 'Logistics manager', phone: '+27 31 555 0141', email: 'thandiwe.mkhize@umgenipaper.example', isPrimary: true },
        { name: 'Deon Pillay', role: 'Despatch supervisor', phone: '+27 31 555 0142', isPrimary: false },
      ]),
    client(2, 'Highveld Agri Supplies', 'Highveld Agri Supplies (Pty) Ltd', '2014/220917/07', '4380229174', 'Agriculture',
      { name: 'Distribution centre', street: '8 Kelvin Street', suburb: 'Germiston South', city: 'Germiston', province: 'Gauteng', postalCode: '1401' },
      [
        { name: 'Pieter van Wyk', role: 'Procurement', phone: '+27 11 555 0172', email: 'pieter@highveldagri.example', isPrimary: true },
        { name: 'Refilwe Sello', role: 'Accounts', phone: '+27 11 555 0173', email: 'accounts@highveldagri.example', isPrimary: false },
      ]),
    client(3, 'Coastal Building Materials', 'Coastal Building Materials CC', '2003/051177/23', '4710511773', 'Construction supply',
      { name: 'Yard', street: '102 Old Main Road', city: 'Pinetown', province: 'KwaZulu-Natal', postalCode: '3610' },
      [{ name: 'Ayesha Moodley', role: 'Operations', phone: '+27 31 555 0188', email: 'ayesha@coastalbm.example', isPrimary: true }]),
    client(4, 'Karoo Packaging Co.', 'Karoo Packaging Company (Pty) Ltd', '2017/402288/07', undefined, 'Packaging',
      { name: 'Factory', street: '5 Union Street', suburb: 'Hamilton', city: 'Bloemfontein', province: 'Free State', postalCode: '9301' },
      [{ name: 'Lerato Mokoena', role: 'Supply chain', phone: '+27 51 555 0119', isPrimary: true }],
      { internalNotes: 'Payment terms under review — confirm credit before large orders.' }),
    client(5, 'Msunduzi Beverages', 'Msunduzi Beverages (Pty) Ltd', '2012/133064/07', '4560133068', 'Food & beverage',
      { name: 'Bottling plant', street: '7 Mkondeni Road', suburb: 'Willowton', city: 'Pietermaritzburg', province: 'KwaZulu-Natal', postalCode: '3201' },
      [
        { name: 'Sibusiso Dlamini', role: 'Distribution lead', phone: '+27 33 555 0164', email: 'sibusiso.d@msunduzibev.example', isPrimary: true },
        { name: 'Kevin Govender', role: 'Despatch', phone: '+27 33 555 0220', isPrimary: false },
      ]),
    client(6, 'Tugela Steel Fabricators', 'Tugela Steel Fabricators (Pty) Ltd', '2006/774510/07', '4290774512', 'Steel & engineering',
      { name: 'Works', street: '14 Forbes Street', suburb: 'Danskraal', city: 'Ladysmith', province: 'KwaZulu-Natal', postalCode: '3370' },
      [{ name: 'Johan Pretorius', role: 'Works manager', phone: '+27 36 555 0133', email: 'johan@tugelasteel.example', isPrimary: true }]),
    client(7, 'Zululand Timber Traders', 'Zululand Timber Traders (Pty) Ltd', '2019/310045/07', undefined, 'Timber',
      { name: 'Sawmill', street: '2 Mill Road', city: 'Empangeni', province: 'KwaZulu-Natal', postalCode: '3880' },
      [{ name: 'Busisiwe Ntuli', role: 'Owner', phone: '+27 35 555 0155', isPrimary: true }],
      { status: 'on_hold', internalNotes: 'On hold: account in arrears. No new orders until cleared.' }),
  ];

  /** Portal users are records only — the client portal is not built. */
  const clientUsers: ClientUser[] = [
    { id: 'cu-01', organisationId: 'cl-01', name: 'Thandiwe Mkhize', email: 'thandiwe.mkhize@umgenipaper.example', role: 'client_admin', status: 'invited' },
    { id: 'cu-02', organisationId: 'cl-01', name: 'Deon Pillay', email: 'deon.pillay@umgenipaper.example', role: 'client_viewer', status: 'invited' },
    { id: 'cu-03', organisationId: 'cl-02', name: 'Pieter van Wyk', email: 'pieter@highveldagri.example', role: 'client_requester', status: 'active' },
  ];

  /* ---------------------------------------------------------------- */
  /* Drivers and vehicles                                               */
  /* ---------------------------------------------------------------- */

  const dr = (
    n: number,
    firstName: string,
    lastName: string,
    licenceCode: Driver['licenceCode'],
    licenceDays: number,
    pdpDays: number | undefined,
    status: Driver['status'],
    assignedVehicleId?: string,
  ): Driver => ({
    id: `dr-${String(n).padStart(2, '0')}`,
    firstName,
    lastName,
    phone: `+27 8${n % 5} 555 01${String(n).padStart(2, '0')}`,
    email: `${firstName}.${lastName}@lri-demo.example`.toLowerCase(),
    licenceCode,
    licenceNumber: `DEMO${400000 + n * 7311}`,
    licenceExpiry: day(licenceDays),
    pdpExpiry: pdpDays === undefined ? undefined : day(pdpDays),
    pdpCategories: pdpDays === undefined ? undefined : ['G'],
    status,
    assignedVehicleId,
  });

  const drivers: Driver[] = [
    dr(1, 'Sipho', 'Ndlovu', 'EC', 410, 120, 'on_trip', 'vh-01'),
    dr(2, 'Bongani', 'Zulu', 'EC', 290, 9, 'on_trip', 'vh-02'),
    dr(3, 'Nomvula', 'Khumalo', 'EC', 530, 240, 'on_trip', 'vh-03'),
    dr(4, 'Themba', 'Mthembu', 'EC1', 150, 150, 'on_trip', 'vh-04'),
    dr(5, 'Ravi', 'Naidoo', 'C1', 700, 300, 'on_trip', 'vh-05'),
    dr(6, 'Lindiwe', 'Shabalala', 'EC', 380, 200, 'on_trip', 'vh-06'),
    dr(7, 'Musa', 'Gumede', 'EC', 90, 180, 'available', 'vh-08'),
    dr(8, 'Andile', 'Cele', 'EC1', 620, 410, 'available'),
    dr(9, 'Kagiso', 'Molefe', 'C1', 240, 60, 'available'),
    dr(10, 'Zanele', 'Mabaso', 'EC', 300, 220, 'available', 'vh-13'),
    dr(11, 'Johannes', 'Botha', 'EC', 450, 330, 'available'),
    dr(12, 'Mandla', 'Ngcobo', 'EC', 510, 260, 'off_duty'),
    dr(13, 'Priya', 'Pillay', 'B', 800, undefined, 'off_duty', 'vh-11'),
    dr(14, 'Xolani', 'Majola', 'EC', 200, 140, 'on_leave'),
  ];

  const v = (
    n: number,
    registration: string,
    type: Vehicle['type'],
    make: string,
    model: string,
    year: number,
    payloadCapacityKg: number | undefined,
    status: Vehicle['status'],
    odometerKm: number,
    nextServiceDueKm: number,
    licenceDays: number,
    assignedDriverId?: string,
    statusNote?: string,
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
    statusNote,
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
    v(8, 'NP 304-771', 'truck_tractor', 'Mercedes-Benz', 'Actros 2645', 2023, 34000, 'available', 98_400, 120_000, 330, 'dr-07'),
    v(9, 'ND 488-310', 'rigid_truck', 'Isuzu', 'FTR 850', 2020, 6000, 'available', 276_800, 280_000, 120),
    v(10, 'ND 701-422', 'rigid_truck', 'UD Trucks', 'Croner PKE 250', 2021, 8000, 'available', 188_300, 200_000, 205),
    v(11, 'NU 219-655', 'light_delivery', 'Toyota', 'Hilux 2.4 GD-6', 2022, 1000, 'available', 121_500, 130_000, 275, 'dr-13'),
    v(12, 'ND 733-190', 'light_delivery', 'Isuzu', 'D-Max 1.9', 2023, 1100, 'available', 54_200, 60_000, 340),
    v(13, 'ND 745-863', 'truck_tractor', 'Volvo', 'FH 480', 2023, 34000, 'available', 142_900, 150_000, 300, 'dr-10'),
    // Payload not yet captured — capacity checks show as incomplete.
    v(14, 'NP 377-028', 'rigid_truck', 'Hino', '300 815', 2020, undefined, 'available', 230_100, 240_000, 110),
    v(15, 'ND 390-547', 'truck_tractor', 'Scania', 'R 460', 2018, 34000, 'maintenance', 715_600, 715_000, 60, undefined, 'Overdue service — booked at workshop'),
    v(16, 'ND 529-914', 'rigid_truck', 'Isuzu', 'FVZ 1400', 2018, 9000, 'maintenance', 455_300, 460_000, 75, undefined, 'Brake inspection'),
    v(17, 'NU 168-233', 'light_delivery', 'Toyota', 'Hilux 2.4 GD-6', 2019, 1000, 'maintenance', 245_700, 250_000, 190, undefined, 'Clutch replacement'),
    v(18, 'ND 266-405', 'truck_tractor', 'Mercedes-Benz', 'Actros 2645', 2017, 34000, 'out_of_service', 802_400, 805_000, -3, undefined, 'Licence disc expired; awaiting roadworthy'),
  ];

  /* ---------------------------------------------------------------- */
  /* Orders                                                             */
  /* ---------------------------------------------------------------- */

  const order = (
    n: number,
    reference: string,
    clientId: string,
    priority: TransportOrder['priority'],
    from: PlaceKey,
    to: PlaceKey,
    cargo: Partial<Cargo> & Pick<Cargo, 'description' | 'quantity' | 'unit'>,
    collectH: number,
    deliverH: number,
    createdH: number,
    extra: Partial<TransportOrder> = {},
  ): TransportOrder => ({
    id: `or-${String(n).padStart(2, '0')}`,
    reference,
    clientId,
    source: 'manager',
    status: 'confirmed',
    priority,
    collection: { place: PLACES[from], contact: SITE_CONTACT[from] },
    delivery: { place: PLACES[to], contact: SITE_CONTACT[to] },
    cargo: { handling: [], ...cargo },
    collectionDate: at(collectH),
    requiredDeliveryBy: at(deliverH),
    createdAt: at(createdH),
    updatedAt: at(createdH),
    history: [
      { at: at(createdH), status: 'draft', by: { name: OPS, role: 'manager' }, note: 'Created' },
      { at: at(createdH + 0.2), status: 'confirmed', by: { name: OPS, role: 'manager' } },
    ],
    ...extra,
  });

  const orders: TransportOrder[] = [
    // Under way
    order(1, 'TO-24081', 'cl-01', 'standard', 'durbanPort', 'cityDeep', { description: 'Paper reels', quantity: 22, unit: 'reels', weightKg: 28_500, handling: ['keep_dry'] }, -7, 4, -30, { clientReference: 'UPC-PO-88213' }),
    order(2, 'TO-24083', 'cl-02', 'urgent', 'richardsBay', 'bloemfontein', { description: 'Fertiliser, bulk bags', quantity: 30, unit: 'bags', weightKg: 30_000, handling: ['keep_dry'] }, -9, 3, -28),
    order(3, 'TO-24085', 'cl-06', 'standard', 'ladysmith', 'midrand', { description: 'Structural steel sections', quantity: 14, unit: 'bundles', weightKg: 31_200 }, -4, 5, -26),
    // Split across two trips: 18 delivered yesterday, 18 at the gate now.
    order(4, 'TO-24086', 'cl-03', 'standard', 'pinetownDepot', 'pmbIndustrial', { description: 'Palletised cement', quantity: 36, unit: 'pallets', weightKg: 16_800, handling: ['keep_dry', 'forklift_required'] }, -26, 1, -40, { specialInstructions: 'Deliver to Gate B. Forklift on site 07:00–16:00.' }),
    order(5, 'TO-24088', 'cl-05', 'standard', 'pmbIndustrial', 'newcastle', { description: 'Beverage cases', quantity: 8, unit: 'pallets', weightKg: 4_500, handling: ['do_not_stack'] }, -2, 6, -18),
    order(17, 'TO-24089', 'cl-05', 'standard', 'pmbIndustrial', 'ladysmith', { description: 'Beverage cases', quantity: 6, unit: 'pallets', weightKg: 3_400, handling: ['do_not_stack'] }, -2, 4, -18),
    order(6, 'TO-24090', 'cl-04', 'urgent', 'bloemfontein', 'durbanPort', { description: 'Corrugated packaging', quantity: 26, unit: 'pallets', weightKg: 18_600 }, -0.5, 10, -16),
    // Scheduled: 40 reels on two trips (one dispatched, one still to assign).
    order(7, 'TO-24092', 'cl-01', 'standard', 'durbanPort', 'polokwane', { description: 'Paper reels', quantity: 40, unit: 'reels', weightKg: 52_000, handling: ['keep_dry'] }, 14, 40, -10, { clientReference: 'UPC-PO-88240' }),
    order(15, 'TO-24093', 'cl-02', 'standard', 'cityDeep', 'durbanPort', { description: 'Maize meal', quantity: 28, unit: 'pallets', weightKg: 25_200 }, 14, 26, -8),
    // Awaiting the manager
    order(8, 'TO-24094', 'cl-02', 'urgent', 'cityDeep', 'richardsBay', { description: 'Animal feed', quantity: 24, unit: 'pallets', weightKg: 22_800 }, 6, 22, -5, {
      status: 'submitted',
      source: 'client_portal',
      requestedByUserId: 'cu-03',
      clientReference: 'HAS-REQ-1042',
      history: [{ at: at(-5), status: 'submitted', by: { name: 'Pieter van Wyk', role: 'client' }, note: 'Sample client request' }],
    }),
    order(9, 'TO-24095', 'cl-03', 'standard', 'pinetownDepot', 'eastLondon', { description: 'Roof sheeting', quantity: 40, unit: 'bundles' }, 20, 44, -4, { specialInstructions: 'Weight to be confirmed by client before loading.' }),
    order(10, 'TO-24096', 'cl-05', 'standard', 'newcastle', 'pmbIndustrial', { description: 'Empty returnable crates', quantity: 12, unit: 'pallets', weightKg: 3_200 }, 26, 32, -3),
    order(11, 'TO-24097', 'cl-06', 'urgent', 'richardsBay', 'ladysmith', { description: 'Steel coil', quantity: 4, unit: 'units', weightKg: 29_000, handling: ['forklift_required'] }, 8, 18, -1.5),
    order(12, 'TO-24098', 'cl-04', 'standard', 'bloemfontein', 'midrand', { description: 'Shrink-wrap film rolls', quantity: 30, unit: 'cartons', weightKg: 6_100 }, 30, 48, -0.8),
    order(18, 'TO-24099', 'cl-01', 'standard', 'durbanPort', 'midrand', { description: 'Paper reels', quantity: 16, unit: 'reels', weightKg: 20_800 }, 50, 70, -0.3, {
      status: 'draft',
      history: [{ at: at(-0.3), status: 'draft', by: { name: OPS, role: 'manager' }, note: 'Created' }],
      internalNotes: 'Waiting for the client’s purchase order number.',
    }),
    // Completed
    order(13, 'TO-24074', 'cl-03', 'standard', 'pinetownDepot', 'ladysmith', { description: 'Bricks', quantity: 20, unit: 'pallets', weightKg: 9_000 }, -30, -22, -60),
    order(16, 'TO-24071', 'cl-06', 'standard', 'durbanPort', 'richardsBay', { description: 'Steel plate', quantity: 12, unit: 'bundles', weightKg: 27_400 }, -52, -44, -80),
    order(14, 'TO-24077', 'cl-01', 'standard', 'durbanPort', 'midrand', { description: 'Paper reels', quantity: 18, unit: 'reels', weightKg: 24_000 }, -34, -20, -58),
  ];
  const byOrder = (id: string) => orders.find((o) => o.id === id)!;

  /* ---------------------------------------------------------------- */
  /* Trips                                                              */
  /* ---------------------------------------------------------------- */

  interface StopSpec {
    orderId: string;
    quantity: number;
    plannedH?: number;
    arrivedH?: number;
    delivered?: { atH: number; receivedBy: string; driver: string };
  }

  const trip = (spec: {
    n: number;
    ref: string;
    status: Trip['status'];
    vehicleId?: string;
    driverId?: string;
    departH: number;
    departedH?: number;
    etaH: number;
    distanceKm?: number;
    progress: number;
    lastH: number;
    stops: StopSpec[];
  }): Trip => {
    const first = byOrder(spec.stops[0]!.orderId);
    const stops: TripStop[] = spec.stops.map((s, i) => {
      const o = byOrder(s.orderId);
      const delivery: DeliveryRecord | undefined = s.delivered && {
        outcome: 'delivered',
        receivedBy: s.delivered.receivedBy,
        quantityDelivered: s.quantity,
        deliveredAt: at(s.delivered.atH),
        recordedAt: at(s.delivered.atH),
        recordedBy: { name: s.delivered.driver, role: 'driver' },
        evidence: [
          { id: `ev-${spec.n}${i}p`, kind: 'photo', status: 'pending_capture', clientVisible: true },
          { id: `ev-${spec.n}${i}s`, kind: 'signature', status: 'pending_capture', clientVisible: true },
        ],
      };
      return {
        id: `st-${spec.n}${i + 1}`,
        sequence: i + 1,
        orderId: o.id,
        place: o.delivery.place,
        contact: o.delivery.contact,
        quantity: s.quantity,
        weightKg: o.cargo.weightKg === undefined ? undefined : Math.round((o.cargo.weightKg * s.quantity) / o.cargo.quantity),
        plannedArrivalAt: at(s.plannedH ?? spec.etaH),
        status: delivery ? 'delivered' : s.arrivedH !== undefined ? 'arrived' : 'pending',
        arrivedAt: s.arrivedH !== undefined ? at(s.arrivedH) : undefined,
        delivery,
      };
    });
    const assigned = spec.status !== 'planned';
    const createdH = spec.departH - 30;
    return {
      id: `tr-${String(spec.n).padStart(2, '0')}`,
      reference: spec.ref,
      status: spec.status,
      origin: first.collection.place,
      collectionContact: first.collection.contact,
      stops,
      vehicleId: assigned ? spec.vehicleId : undefined,
      driverId: assigned ? spec.driverId : undefined,
      plannedDepartureAt: at(spec.departH),
      estimatedArrivalAt: at(spec.etaH),
      distanceKm: spec.distanceKm,
      dispatchedAt: assigned ? at(createdH + 4) : undefined,
      acceptedAt: assigned && spec.status !== 'dispatched' ? at(createdH + 5) : undefined,
      departedAt: spec.departedH !== undefined ? at(spec.departedH) : undefined,
      arrivedAt: stops.find((s) => s.status === 'arrived')?.arrivedAt,
      completedAt: spec.status === 'completed' ? stops.at(-1)!.delivery!.deliveredAt : undefined,
      progress: spec.progress,
      lastStatusUpdateAt: at(spec.lastH),
      statusHistory: [],
      createdAt: at(createdH),
    };
  };

  const trips: Trip[] = [
    trip({ n: 1, ref: 'TRP-1187', status: 'in_transit', vehicleId: 'vh-01', driverId: 'dr-01', departH: -7, departedH: -6.5, etaH: 1.75, distanceKm: 568, progress: 0.72, lastH: -0.4, stops: [{ orderId: 'or-01', quantity: 22 }] }),
    trip({ n: 2, ref: 'TRP-1188', status: 'delayed', vehicleId: 'vh-02', driverId: 'dr-02', departH: -9, departedH: -8.5, etaH: 4.5, distanceKm: 690, progress: 0.55, lastH: -0.9, stops: [{ orderId: 'or-02', quantity: 30 }] }),
    trip({ n: 3, ref: 'TRP-1189', status: 'in_transit', vehicleId: 'vh-03', driverId: 'dr-03', departH: -4, departedH: -3.8, etaH: 1.5, distanceKm: 365, progress: 0.61, lastH: -0.25, stops: [{ orderId: 'or-03', quantity: 14 }] }),
    trip({ n: 4, ref: 'TRP-1190', status: 'delivering', vehicleId: 'vh-04', driverId: 'dr-04', departH: -2, departedH: -1.6, etaH: 0.25, distanceKm: 72, progress: 1, lastH: -0.1, stops: [{ orderId: 'or-04', quantity: 18, arrivedH: -0.1 }] }),
    // Multi-stop: Ladysmith delivered, now heading to Newcastle.
    trip({ n: 5, ref: 'TRP-1191', status: 'in_transit', vehicleId: 'vh-05', driverId: 'dr-05', departH: -3, departedH: -2.9, etaH: 2.2, distanceKm: 255, progress: 0.6, lastH: -0.2, stops: [
      { orderId: 'or-17', quantity: 6, plannedH: -0.6, arrivedH: -0.7, delivered: { atH: -0.25, receivedBy: 'Riaan du Toit', driver: 'Ravi Naidoo' } },
      { orderId: 'or-05', quantity: 8 },
    ] }),
    trip({ n: 6, ref: 'TRP-1192', status: 'loading', vehicleId: 'vh-06', driverId: 'dr-06', departH: 0.5, etaH: 8.5, distanceKm: 630, progress: 0, lastH: -0.3, stops: [{ orderId: 'or-06', quantity: 26 }] }),
    trip({ n: 7, ref: 'TRP-1193', status: 'dispatched', vehicleId: 'vh-08', driverId: 'dr-07', departH: 18, etaH: 30, distanceKm: 840, progress: 0, lastH: -9, stops: [{ orderId: 'or-07', quantity: 20 }] }),
    trip({ n: 10, ref: 'TRP-1194', status: 'accepted', vehicleId: 'vh-01', driverId: 'dr-01', departH: 14, etaH: 22, distanceKm: 568, progress: 0, lastH: -7, stops: [{ orderId: 'or-15', quantity: 28 }] }),
    // Planned, not yet dispatched — no vehicle or driver.
    trip({ n: 12, ref: 'TRP-1195', status: 'planned', departH: 20, etaH: 33, distanceKm: 840, progress: 0, lastH: -2, stops: [{ orderId: 'or-07', quantity: 20 }] }),
    // History
    trip({ n: 8, ref: 'TRP-1181', status: 'completed', vehicleId: 'vh-09', driverId: 'dr-08', departH: -27, departedH: -27, etaH: -22.5, distanceKm: 232, progress: 1, lastH: -22, stops: [{ orderId: 'or-13', quantity: 20, arrivedH: -22.6, delivered: { atH: -22, receivedBy: 'N. Pillay', driver: 'Andile Cele' } }] }),
    trip({ n: 9, ref: 'TRP-1183', status: 'completed', vehicleId: 'vh-13', driverId: 'dr-10', departH: -30, departedH: -30, etaH: -21, distanceKm: 590, progress: 1, lastH: -20.4, stops: [{ orderId: 'or-14', quantity: 18, arrivedH: -21, delivered: { atH: -20.4, receivedBy: 'K. Sithole', driver: 'Zanele Mabaso' } }] }),
    trip({ n: 11, ref: 'TRP-1179', status: 'completed', vehicleId: 'vh-01', driverId: 'dr-01', departH: -51, departedH: -51, etaH: -47.5, distanceKm: 180, progress: 1, lastH: -46.9, stops: [{ orderId: 'or-16', quantity: 12, arrivedH: -47.5, delivered: { atH: -46.9, receivedBy: 'M. Ferreira', driver: 'Sipho Ndlovu' } }] }),
    trip({ n: 13, ref: 'TRP-1184', status: 'completed', vehicleId: 'vh-16', driverId: 'dr-04', departH: -25, departedH: -24.8, etaH: -23.3, distanceKm: 72, progress: 1, lastH: -22.8, stops: [{ orderId: 'or-04', quantity: 18, arrivedH: -23.3, delivered: { atH: -22.8, receivedBy: 'Kevin Govender', driver: 'Themba Mthembu' } }] }),
  ];

  // Delay currently reported on TRP-1188.
  trips.find((t) => t.id === 'tr-02')!.delay = { reason: 'road_closure', minutes: 130, note: 'N3 closed near Harrismith', reportedAt: at(-0.9) };

  const driverName = (id?: string) => {
    const d = drivers.find((x) => x.id === id);
    return d ? `${d.firstName} ${d.lastName}` : 'Driver';
  };
  for (const t of trips) t.statusHistory = buildHistory(t, driverName(t.driverId));

  // Order statuses follow the same derivation the live rules use.
  for (const o of orders) {
    const derived = deriveOrderStatus(o, trips);
    if (derived !== o.status) {
      o.status = derived;
      const latest = Math.max(...trips.filter((t) => t.stops.some((s) => s.orderId === o.id)).map((t) => Date.parse(t.lastStatusUpdateAt)));
      o.updatedAt = new Date(latest).toISOString();
      o.history.push({ at: o.updatedAt, status: derived, by: { name: 'LRI Fleet', role: 'system' } });
    }
  }

  /* ---------------------------------------------------------------- */
  /* Alerts and activity                                                */
  /* ---------------------------------------------------------------- */

  const alerts: OperationalAlert[] = [
    { id: 'al-01', severity: 'critical', category: 'trip_delay', title: 'Trip TRP-1188 running late', message: 'Driver reported a road closure near Harrismith. Revised ETA is 1 h 30 min after the required delivery time.', createdAt: at(-0.9), related: { kind: 'trip', id: 'tr-02' } },
    { id: 'al-02', severity: 'critical', category: 'compliance', title: 'Licence disc expired — LRI-018', message: 'Vehicle ND 266-405 has an expired licence disc and must not be dispatched.', createdAt: at(-3), related: { kind: 'vehicle', id: 'vh-18' } },
    { id: 'al-03', severity: 'warning', category: 'vehicle_maintenance', title: 'Service overdue — LRI-015', message: 'Odometer has passed the scheduled service interval by 600 km.', createdAt: at(-5), related: { kind: 'vehicle', id: 'vh-15' } },
    { id: 'al-04', severity: 'warning', category: 'driver', title: 'PrDP expiring — Bongani Zulu', message: 'Professional driving permit expires in 9 days.', createdAt: at(-7), related: { kind: 'driver', id: 'dr-02' } },
    { id: 'al-05', severity: 'warning', category: 'order', title: '2 urgent orders need attention', message: 'Client request TO-24094 awaits review, and TO-24097 has no trip planned. Both collect within 8 hours.', createdAt: at(-1.2), related: { kind: 'order', id: 'or-11' } },
    { id: 'al-06', severity: 'info', category: 'compliance', title: 'Licence disc renewal due — LRI-007', message: 'Licence disc for ND 612-559 expires in 18 days.', createdAt: at(-20), related: { kind: 'vehicle', id: 'vh-07' } },
  ];

  const activity: ActivityEvent[] = [
    { id: 'ac-01', type: 'trip_loading', message: 'TRP-1192 started loading at Hamilton Industrial, Bloemfontein', actorName: 'Lindiwe Shabalala', actorRole: 'driver', occurredAt: at(-0.3), related: { kind: 'trip', id: 'tr-06' } },
    { id: 'ac-11', type: 'stop_delivered', message: 'TRP-1191 delivered at Danskraal Industrial (TO-24089) — received by Riaan du Toit', actorName: 'Ravi Naidoo', actorRole: 'driver', occurredAt: at(-0.25), related: { kind: 'trip', id: 'tr-05' } },
    { id: 'ac-02', type: 'order_confirmed', message: 'Order TO-24098 confirmed for Karoo Packaging Co.', actorName: OPS, actorRole: 'manager', occurredAt: at(-0.8), related: { kind: 'order', id: 'or-12' } },
    { id: 'ac-03', type: 'trip_delayed', message: 'TRP-1188 delayed — road closure, +130 min', actorName: 'Bongani Zulu', actorRole: 'driver', occurredAt: at(-0.9), related: { kind: 'trip', id: 'tr-02' } },
    { id: 'ac-05', type: 'order_confirmed', message: 'Urgent order TO-24097 confirmed for Tugela Steel Fabricators', actorName: OPS, actorRole: 'manager', occurredAt: at(-1.5), related: { kind: 'order', id: 'or-11' } },
    { id: 'ac-06', type: 'trip_departed', message: 'TRP-1190 departed LRI Depot – Pinetown, Pinetown', actorName: 'Themba Mthembu', actorRole: 'driver', occurredAt: at(-1.6), related: { kind: 'trip', id: 'tr-04' } },
    { id: 'ac-12', type: 'trip_planned', message: 'TRP-1195 planned for TO-24092', actorName: OPS, actorRole: 'manager', occurredAt: at(-2), related: { kind: 'trip', id: 'tr-12' } },
    { id: 'ac-07', type: 'vehicle_status_changed', message: 'LRI-016 set to maintenance — brake inspection', actorName: 'Workshop', actorRole: 'system', occurredAt: at(-2.5), related: { kind: 'vehicle', id: 'vh-16' } },
    { id: 'ac-08', type: 'trip_departed', message: 'TRP-1189 departed Danskraal Industrial, Ladysmith', actorName: 'Nomvula Khumalo', actorRole: 'driver', occurredAt: at(-3.8), related: { kind: 'trip', id: 'tr-03' } },
    { id: 'ac-04', type: 'order_submitted', message: 'Transport request TO-24094 received from Pieter van Wyk', actorName: 'Pieter van Wyk', actorRole: 'client', occurredAt: at(-5), related: { kind: 'order', id: 'or-08' } },
    { id: 'ac-09', type: 'trip_dispatched', message: 'TRP-1193 dispatched to Musa Gumede with LRI-008', actorName: OPS, actorRole: 'manager', occurredAt: at(-8), related: { kind: 'trip', id: 'tr-07' } },
    { id: 'ac-10', type: 'trip_completed', message: 'TRP-1183 completed — 1 stop(s)', actorName: 'Zanele Mabaso', actorRole: 'driver', occurredAt: at(-20.4), related: { kind: 'trip', id: 'tr-09' } },
  ];

  const records = { vehicles, drivers, clients, clientUsers, orders, trips, alerts, activity, amendments: [], compliance: structuredClone(DEFAULT_COMPLIANCE) };
  // Audit entries carry the human reference of their record.
  records.activity = activity.map((a) => ({ ...a, reference: referenceOf(records, a.related) }));
  return records;
}

/** Plausible status timeline for a sample trip, derived from its timestamps. */
function buildHistory(t: Trip, driver: string): TripStatusChange[] {
  const h: TripStatusChange[] = [];
  const shift = (iso: string, hours: number) => new Date(Date.parse(iso) + hours * 3_600_000).toISOString();
  const add = (status: TripStatusChange['status'], at: string, byDriver = true, note?: string) =>
    h.push({ status, at, byName: byDriver ? driver : OPS, byRole: byDriver ? 'driver' : 'manager', note });

  add('planned', t.createdAt, false);
  if (t.status === 'planned') return h;
  add('dispatched', t.dispatchedAt!, false);
  if (t.status === 'dispatched') return h;
  add('accepted', t.acceptedAt!);
  if (t.status === 'accepted') return h;
  add('loading', t.departedAt ? shift(t.departedAt, -1) : t.lastStatusUpdateAt);
  if (!t.departedAt) return h;
  add('in_transit', t.departedAt);
  const stops = [...t.stops].sort((a, b) => a.sequence - b.sequence);
  for (const s of stops) {
    if (!s.arrivedAt) break;
    add('delivering', s.arrivedAt, true, stops.length > 1 ? `Stop ${s.sequence} of ${stops.length}: ${s.place.name}` : undefined);
    if (!s.delivery) break;
    const last = s === stops.at(-1);
    add(last ? 'completed' : 'in_transit', s.delivery.deliveredAt, true, last ? undefined : `Stop ${s.sequence} delivered`);
  }
  if (t.status === 'delayed') add('delayed', t.lastStatusUpdateAt, true, 'Road closure · +130 min · N3 closed near Harrismith');
  return h;
}
