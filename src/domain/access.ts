/**
 * Access rules, written now so a client portal can be added later without
 * reshaping the data. No client portal is built in Stage 3.
 *
 *  - A client organisation is a `Client`; portal users (`ClientUser`) belong
 *    to exactly one organisation.
 *  - Client users only ever see their own organisation's orders.
 *  - Client requests arrive as `submitted` orders and wait for manager review;
 *    they are never planned or dispatched automatically.
 *  - Clients see a reduced shipment view: no internal notes, driver phone
 *    numbers, vehicle details, alerts or manager-only history.
 */
import { DomainError } from './errors';
import { orderFulfilment, tripsCarryingOrder, validateOrderInput, type OrderInput } from './orders';
import { nextReference, type FleetRecords, type OpContext } from './records';
import type { CargoUnit, ClientUserRole, DeliveryOutcome, EvidenceRef, OrderStatus, StopStatus, TransportOrder, Trip } from './types';

export type Principal =
  | { kind: 'manager' }
  | { kind: 'driver'; driverId: string }
  | { kind: 'client'; userId: string; organisationId: string; role: ClientUserRole };

export type ClientPermission = 'request_transport' | 'view_shipments' | 'view_delivery_evidence' | 'manage_users';

/**
 * PRODUCT-OWNER CONFIRMATION NEEDED: proposed client roles.
 */
export const CLIENT_PERMISSIONS: Record<ClientUserRole, readonly ClientPermission[]> = {
  client_admin: ['request_transport', 'view_shipments', 'view_delivery_evidence', 'manage_users'],
  client_requester: ['request_transport', 'view_shipments', 'view_delivery_evidence'],
  client_viewer: ['view_shipments'],
};

export const hasPermission = (p: Principal, perm: ClientPermission) =>
  p.kind === 'manager' || (p.kind === 'client' && CLIENT_PERMISSIONS[p.role].includes(perm));

export function canViewOrder(p: Principal, order: TransportOrder, trips: readonly Trip[]): boolean {
  if (p.kind === 'manager') return true;
  if (p.kind === 'client') return order.clientId === p.organisationId && hasPermission(p, 'view_shipments');
  return tripsCarryingOrder(trips, order.id).some((t) => t.driverId === p.driverId && t.status !== 'planned');
}

export const visibleOrders = (p: Principal, records: Pick<FleetRecords, 'orders' | 'trips'>) =>
  records.orders.filter((o) => canViewOrder(p, o, records.trips));

/** What a client may see about one shipment. */
export interface ClientShipmentView {
  reference: string;
  clientReference?: string;
  status: OrderStatus;
  collectionDate: string;
  requiredDeliveryBy: string;
  cargo: { description: string; quantity: number; unit: string };
  delivered: number;
  deliveries: {
    status: StopStatus;
    destination: string;
    quantity: number;
    plannedArrivalAt?: string;
    outcome?: DeliveryOutcome;
    receivedBy?: string;
    deliveredAt?: string;
    evidence: Pick<EvidenceRef, 'id' | 'kind' | 'uri'>[];
  }[];
}

export function toClientShipmentView(p: Principal, order: TransportOrder, trips: readonly Trip[]): ClientShipmentView {
  if (p.kind !== 'client' || !canViewOrder(p, order, trips)) throw new DomainError('forbidden', 'Not your organisation’s shipment.');
  const showEvidence = hasPermission(p, 'view_delivery_evidence');
  const carrying = tripsCarryingOrder(trips, order.id).filter((t) => t.status !== 'cancelled' && t.status !== 'planned');
  return {
    reference: order.reference,
    clientReference: order.clientReference,
    status: order.status,
    collectionDate: order.collectionDate,
    requiredDeliveryBy: order.requiredDeliveryBy,
    cargo: { description: order.cargo.description, quantity: order.cargo.quantity, unit: order.cargo.unit },
    delivered: orderFulfilment(order, trips).delivered,
    deliveries: carrying.flatMap((t) =>
      t.stops
        .filter((s) => s.orderId === order.id && s.status !== 'cancelled')
        .map((s) => ({
          status: s.status,
          destination: `${s.place.name}, ${s.place.city}`,
          quantity: s.quantity,
          plannedArrivalAt: s.plannedArrivalAt,
          outcome: s.delivery?.outcome,
          receivedBy: s.delivery?.receivedBy,
          deliveredAt: s.delivery?.deliveredAt,
          evidence: showEvidence
            ? (s.delivery?.evidence ?? [])
                .filter((e) => e.clientVisible && e.status === 'captured')
                .map(({ id, kind, uri }) => ({ id, kind, uri }))
            : [],
        })),
    ),
  };
}

/**
 * A client user's transport request. Lands as `submitted` for manager review;
 * internal notes and priority are manager-owned and ignored here.
 */
export function submitClientRequest(ctx: OpContext, principal: Principal, input: Omit<OrderInput, 'internalNotes'>): TransportOrder {
  if (principal.kind !== 'client' || !hasPermission(principal, 'request_transport')) {
    throw new DomainError('forbidden', 'You don’t have permission to request transport.');
  }
  const user = ctx.records.clientUsers.find((u) => u.id === principal.userId);
  if (!user || user.status !== 'active' || user.organisationId !== principal.organisationId) {
    throw new DomainError('forbidden', 'Your account is not active.');
  }
  const scoped = { ...input, clientId: principal.organisationId, priority: 'standard' as const, internalNotes: undefined };
  const errors = validateOrderInput(scoped, { records: ctx.records, now: ctx.now, checkCollectionInPast: true });
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some request details need attention.', errors);
  const at = ctx.now.toISOString();
  const order: TransportOrder = {
    ...scoped,
    cargo: { ...scoped.cargo, quantity: scoped.cargo.quantity!, unit: scoped.cargo.unit as CargoUnit },
    id: ctx.newId('or'),
    reference: nextReference(ctx.records.orders.map((o) => o.reference), 'TO-', 24001),
    source: 'client_portal',
    requestedByUserId: user.id,
    status: 'submitted',
    createdAt: at,
    updatedAt: at,
    history: [{ at, status: 'submitted', by: { name: user.name, role: 'client' } }],
  };
  ctx.records.orders.push(order);
  ctx.records.activity.push({
    id: ctx.newId('ac'),
    type: 'order_submitted',
    message: `Transport request ${order.reference} received from ${user.name}`,
    actorName: user.name,
    actorRole: 'client',
    occurredAt: at,
    related: { kind: 'order', id: order.id },
  });
  return order;
}
