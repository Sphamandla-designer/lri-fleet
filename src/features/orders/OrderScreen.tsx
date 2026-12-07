import { Ban, CircleCheck, Pencil, Route as RouteIcon, SearchX } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, ButtonLink, Card, CardHeader, EmptyState, Notice, ProgressBar, SkeletonList, StatusChip } from '@/components/ui';
import {
  deliveryOutcomeMeta,
  formatQuantity,
  handlingLabel,
  orderStatusMeta,
  stopStatusMeta,
  tripStatusMeta,
} from '@/domain/labels';
import { orderFulfilment, tripsCarryingOrder } from '@/domain/orders';
import type { Place, TransportOrder } from '@/domain/types';
import { formatDateTime, formatNumber } from '@/lib/format';
import { describeError } from '@/services/api/errors';
import { useCancelOrder, useConfirmOrder } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { Facts, Figure } from '../ops/components';
import { ConfirmDialog } from '../ops/ConfirmDialog';
import { HistoryList } from '../ops/HistoryList';
import { ReasonDialog } from '../ops/ReasonDialog';
import { driverName, useOpsData, type OpsData } from '../ops/useOpsData';
import { needsPlanning } from './orderUtils';
import styles from '../ops/Ops.module.css';

const address = (p: Place) => [p.name, p.street, p.suburb, p.city, p.province, p.postalCode].filter(Boolean).join(', ');

export function OrderScreen() {
  const { orderId } = useParams();
  const state = useOpsData();
  const back = { to: paths.orders, label: 'Orders' };
  return (
    <QueryBoundary
      state={state}
      compact={false}
      loading={
        <>
          <PageHeader title="Order" back={back} />
          <Card>
            <SkeletonList rows={4} rowHeight={56} label="Loading order" />
          </Card>
        </>
      }
      isEmpty={(d) => !d.orderById.has(orderId ?? '')}
      empty={
        <>
          <PageHeader title="Order not found" back={back} />
          <Card>
            <EmptyState icon={<SearchX size={22} />} title="This order doesn’t exist" action={<ButtonLink to={paths.orders}>Back to orders</ButtonLink>} />
          </Card>
        </>
      }
    >
      {(d) => <OrderDetail data={d} order={d.orderById.get(orderId!)!} back={back} />}
    </QueryBoundary>
  );
}

function OrderDetail({ data, order: o, back }: { data: OpsData; order: TransportOrder; back: { to: string; label: string } }) {
  const user = useSessionUser();
  const confirm = useConfirmOrder(user);
  const cancel = useCancelOrder(user);
  const [dialog, setDialog] = useState<'confirm' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const client = data.clientById.get(o.clientId);
  const meta = orderStatusMeta[o.status];
  const f = orderFulfilment(o, data.trips);
  const trips = tripsCarryingOrder(data.trips, o.id).sort((a, b) => Date.parse(a.plannedDepartureAt) - Date.parse(b.plannedDepartureAt));
  const plannedTrips = trips.filter((t) => t.status === 'planned');
  const closed = o.status === 'delivered' || o.status === 'cancelled';
  const isRequest = o.status === 'submitted';
  const canConfirm = o.status === 'draft' || isRequest;
  const canPlan = needsPlanning(o, data.trips);
  const requester = o.requestedByUserId ? data.clientUsers.find((u) => u.id === o.requestedByUserId) : undefined;

  const open = (which: 'confirm' | 'cancel') => {
    setError(null);
    setDialog(which);
  };
  const close = () => {
    if (!confirm.isPending && !cancel.isPending) setDialog(null);
  };

  async function doConfirm() {
    try {
      await confirm.mutateAsync(o.id);
      setDialog(null);
      flash.show(isRequest ? `Request ${o.reference} approved. Plan a trip when ready.` : `Order ${o.reference} confirmed.`);
    } catch (err) {
      setError(describeError(err));
    }
  }
  async function doCancel(reason: string) {
    try {
      await cancel.mutateAsync({ id: o.id, reason });
      setDialog(null);
      flash.show(isRequest ? `Request ${o.reference} rejected.` : `Order ${o.reference} cancelled.`, 'info');
    } catch (err) {
      setError(describeError(err));
    }
  }

  return (
    <>
      <PageHeader
        title={o.reference}
        back={back}
        description={
          <span className={styles.inline}>
            <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
            {o.priority === 'urgent' && <StatusChip tone="critical">Urgent</StatusChip>}
            {client ? <Link className={styles.tapLink} to={paths.client(client.id)}>{client.name}</Link> : 'Unknown client'}
          </span>
        }
        actions={
          <div className={styles.actionBar}>
            {canPlan && (
              <ButtonLink to={paths.tripNew(o.id)} icon={<RouteIcon size={18} aria-hidden="true" />}>
                Plan trip
              </ButtonLink>
            )}
            {canConfirm && (
              <Button onClick={() => open('confirm')} icon={<CircleCheck size={18} aria-hidden="true" />}>
                {isRequest ? 'Approve request' : 'Confirm order'}
              </Button>
            )}
            {!closed && (
              <ButtonLink variant="secondary" to={paths.orderEdit(o.id)} icon={<Pencil size={18} aria-hidden="true" />}>
                Edit
              </ButtonLink>
            )}
            {!closed && (
              <Button variant="danger" onClick={() => open('cancel')} icon={<Ban size={18} aria-hidden="true" />}>
                {isRequest ? 'Reject' : 'Cancel order'}
              </Button>
            )}
          </div>
        }
      />

      <div className={styles.twoCol}>
        <div className={styles.stack}>
          {isRequest && (
            <Notice tone="warning" title="Client request awaiting review">
              {requester ? `Requested by ${requester.name}. ` : ''}Nothing is planned or dispatched until you approve it.
            </Notice>
          )}
          {o.status === 'draft' && <Notice tone="info">Draft — confirm the order before planning trips.</Notice>}
          {o.status === 'cancelled' && (
            <Notice tone="neutral" title={isRequest ? 'Request rejected' : 'Order cancelled'}>
              {o.cancellationReason}
            </Notice>
          )}
          {f.failed > 0 && !closed && (
            <Notice tone="critical" title="Needs replanning">
              {formatQuantity(f.failed, o.cargo.unit)} could not be delivered. Plan another trip for the balance.
            </Notice>
          )}

          <Card as="section" aria-labelledby="fulfilment-heading">
            <CardHeader title="Fulfilment" titleId="fulfilment-heading" subtitle={`Ordered: ${formatQuantity(f.ordered, o.cargo.unit)}`} />
            <div className={styles.figures}>
              <Figure value={f.delivered} label="Delivered" />
              <Figure value={f.allocatedOpen} label="On planned trips" />
              <Figure value={f.unplanned} label="Still to plan" />
              <Figure value={f.failed} label="Failed / short" />
            </div>
            <div style={{ marginTop: 16 }}>
              <ProgressBar value={f.ordered ? f.delivered / f.ordered : 0} label={`${o.reference} delivered`} tone={o.status === 'delivered' ? 'success' : 'info'} />
            </div>
          </Card>

          <Card as="section" aria-labelledby="order-trips">
            <CardHeader
              title="Trips and deliveries"
              titleId="order-trips"
              count={trips.length}
              action={
                canPlan ? (
                  <ButtonLink size="sm" variant="secondary" to={paths.tripNew(o.id)}>
                    Plan trip
                  </ButtonLink>
                ) : undefined
              }
            />
            {trips.length === 0 ? (
              <EmptyState compact title="No trips yet" description={canPlan ? 'Plan a trip to schedule this order.' : undefined} />
            ) : (
              trips.map((t) => {
                const stops = t.stops.filter((s) => s.orderId === o.id);
                return (
                  <div key={t.id} className={styles.block}>
                    <p className={styles.blockTitle}>
                      <Link className={styles.tapLink} to={paths.trip(t.id)}>{t.reference}</Link>
                      <StatusChip tone={tripStatusMeta[t.status].tone}>{tripStatusMeta[t.status].label}</StatusChip>
                    </p>
                    <p className={styles.muted}>
                      {t.status === 'planned'
                        ? 'Not yet dispatched'
                        : `${driverName(t.driverId ? data.driverById.get(t.driverId) : undefined)} · ${t.vehicleId ? data.vehicleById.get(t.vehicleId)?.fleetNumber : 'No vehicle'}`}{' '}
                      · departs {formatDateTime(t.plannedDepartureAt)}
                    </p>
                    {stops.map((s) => (
                      <p key={s.id} className={styles.inline} style={{ marginTop: 6, fontSize: 14 }}>
                        Stop {s.sequence}: {formatQuantity(s.quantity, o.cargo.unit)}
                        {!s.delivery && <StatusChip tone={stopStatusMeta[s.status].tone}>{stopStatusMeta[s.status].label}</StatusChip>}
                        {s.delivery && (
                          <>
                            <StatusChip tone={deliveryOutcomeMeta[s.delivery.outcome].tone}>{deliveryOutcomeMeta[s.delivery.outcome].label}</StatusChip>
                            {s.delivery.receivedBy && <span>Received by {s.delivery.receivedBy}</span>}
                            {s.delivery.outcome === 'delivered_with_exceptions' && <span>({s.delivery.quantityDelivered} accepted)</span>}
                          </>
                        )}
                      </p>
                    ))}
                  </div>
                );
              })
            )}
          </Card>

          <Card as="section" aria-labelledby="order-history">
            <CardHeader title="History" titleId="order-history" />
            <HistoryList
              label="Order history"
              items={o.history.map((h, i) => ({
                key: `${h.at}-${i}`,
                title: orderStatusMeta[h.status].label,
                at: h.at,
                by: h.by.role === 'system' ? 'Updated from trips' : `${h.by.name} (${h.by.role})`,
                note: h.note,
              }))}
            />
          </Card>
        </div>

        <div className={styles.stack}>
          <Card as="section" aria-labelledby="order-route">
            <CardHeader title="Collection and delivery" titleId="order-route" />
            <div className={styles.block}>
              <p className={styles.blockTitle}>Collection</p>
              <Facts
                items={[
                  ['Address', address(o.collection.place)],
                  ['Contact', `${o.collection.contact.name} · ${o.collection.contact.phone}`],
                  ['Collect from', formatDateTime(o.collectionDate)],
                ]}
              />
            </div>
            <div className={styles.block}>
              <p className={styles.blockTitle}>Delivery</p>
              <Facts
                items={[
                  ['Address', address(o.delivery.place)],
                  ['Contact', `${o.delivery.contact.name} · ${o.delivery.contact.phone}`],
                  ['Deliver by', formatDateTime(o.requiredDeliveryBy)],
                ]}
              />
            </div>
          </Card>
          <Card as="section" aria-labelledby="order-cargo">
            <CardHeader title="Cargo" titleId="order-cargo" />
            <Facts
              items={[
                ['Description', o.cargo.description],
                ['Quantity', formatQuantity(o.cargo.quantity, o.cargo.unit)],
                ['Weight', o.cargo.weightKg !== undefined ? `${formatNumber(o.cargo.weightKg)} kg` : undefined, 'Not provided — capacity can’t be checked'],
                [
                  'Dimensions',
                  o.cargo.dimensions ? `${o.cargo.dimensions.lengthM} × ${o.cargo.dimensions.widthM} × ${o.cargo.dimensions.heightM} m` : undefined,
                ],
                ['Handling', o.cargo.handling.length ? o.cargo.handling.map((h) => handlingLabel[h]).join(', ') : 'None'],
              ]}
            />
          </Card>
          <Card as="section" aria-labelledby="order-refs">
            <CardHeader title="References and notes" titleId="order-refs" />
            <Facts
              items={[
                ['Client reference', o.clientReference],
                ['Source', o.source === 'client_portal' ? 'Client request' : 'Entered by LRI'],
                ['Instructions', o.specialInstructions, 'None'],
                ['Internal notes', o.internalNotes, 'None'],
                ['Created', formatDateTime(o.createdAt)],
              ]}
            />
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={dialog === 'confirm'}
        title={isRequest ? `Approve ${o.reference}?` : `Confirm ${o.reference}?`}
        description={isRequest ? 'The request becomes a confirmed order. No trip is planned or dispatched automatically.' : 'Confirmed orders can be planned onto trips.'}
        confirmLabel={isRequest ? 'Approve request' : 'Confirm order'}
        pending={confirm.isPending}
        error={error}
        onClose={close}
        onConfirm={doConfirm}
      />
      <ReasonDialog
        open={dialog === 'cancel'}
        title={isRequest ? `Reject ${o.reference}?` : `Cancel ${o.reference}?`}
        description={isRequest ? 'The client request is closed and nothing is planned.' : 'Cancelled orders can’t be reopened.'}
        label={isRequest ? 'Reason for rejecting *' : 'Reason for cancelling *'}
        confirmLabel={isRequest ? 'Reject request' : 'Cancel order'}
        pending={cancel.isPending}
        error={error}
        onClose={close}
        onConfirm={doCancel}
      >
        {plannedTrips.length > 0 && (
          <Notice tone="warning">
            Planned trip{plannedTrips.length > 1 ? 's' : ''} {plannedTrips.map((t) => t.reference).join(', ')} will be cancelled too.
          </Notice>
        )}
      </ReasonDialog>
    </>
  );
}
