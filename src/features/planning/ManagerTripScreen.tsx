import { Ban, Pencil, SearchX, Send } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, ButtonLink, Card, CardHeader, EmptyState, Notice, ProgressBar, SkeletonList, StatusChip } from '@/components/ui';
import { delayReasonLabel, deliveryOutcomeMeta, failedReasonLabel, formatQuantity, tripStatusMeta, vehicleTypeLabel } from '@/domain/labels';
import { CANCELLABLE_TRIP_STATUSES } from '@/domain/planning';
import { orderedStops, stopCounts } from '@/domain/tripWorkflow';
import type { Trip } from '@/domain/types';
import { useNow } from '@/hooks/useNow';
import { formatClock, formatDateTime, formatNumber } from '@/lib/format';
import { describeError } from '@/services/api/errors';
import { useCancelTrip } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { Facts } from '../ops/components';
import { ReasonDialog } from '../ops/ReasonDialog';
import { driverName, useOpsData, type OpsData } from '../ops/useOpsData';
import { TripStops } from '../trips/TripStops';
import { TripTimeline } from '../trips/TripTimeline';
import styles from '../ops/Ops.module.css';

export function ManagerTripScreen() {
  const { tripId } = useParams();
  const state = useOpsData();
  const back = { to: paths.trips, label: 'Trips' };
  return (
    <QueryBoundary
      state={state}
      compact={false}
      loading={
        <>
          <PageHeader title="Trip" back={back} />
          <Card>
            <SkeletonList rows={4} rowHeight={56} label="Loading trip" />
          </Card>
        </>
      }
      isEmpty={(d) => !d.tripById.has(tripId ?? '')}
      empty={
        <>
          <PageHeader title="Trip not found" back={back} />
          <Card>
            <EmptyState icon={<SearchX size={22} />} title="This trip doesn’t exist" action={<ButtonLink to={paths.trips}>Back to trips</ButtonLink>} />
          </Card>
        </>
      }
    >
      {(d) => <TripDetail data={d} trip={d.tripById.get(tripId!)!} back={back} />}
    </QueryBoundary>
  );
}

function TripDetail({ data, trip: t, back }: { data: OpsData; trip: Trip; back: { to: string; label: string } }) {
  const now = useNow();
  const user = useSessionUser();
  const cancel = useCancelTrip(user);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const meta = tripStatusMeta[t.status];
  const vehicle = t.vehicleId ? data.vehicleById.get(t.vehicleId) : undefined;
  const driver = t.driverId ? data.driverById.get(t.driverId) : undefined;
  const { total, done } = stopCounts(t);
  const underWay = ['loading', 'in_transit', 'delayed', 'delivering'].includes(t.status);
  const cancellable = CANCELLABLE_TRIP_STATUSES.includes(t.status);
  const recorded = orderedStops(t).filter((s) => s.delivery);
  const weights = t.stops.filter((s) => s.status !== 'cancelled').map((s) => s.weightKg);
  const weightKnown = weights.every((w) => w !== undefined);
  const weight = weights.reduce<number>((a, w) => a + (w ?? 0), 0);

  async function doCancel(reason: string) {
    try {
      await cancel.mutateAsync({ id: t.id, reason });
      setOpen(false);
      flash.show(`${t.reference} cancelled.${driver && t.status !== 'planned' ? ` ${driver.firstName} no longer sees it.` : ''}`, 'info');
    } catch (err) {
      setError(describeError(err));
    }
  }

  return (
    <>
      <PageHeader
        title={t.reference}
        back={back}
        description={
          <span className={styles.inline}>
            <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
            {t.origin.city} → {t.stops.at(-1)?.place.city}
            {total > 1 ? ` · ${total} stops` : ''}
          </span>
        }
        actions={
          <div className={styles.actionBar}>
            {t.status === 'planned' && (
              <ButtonLink to={paths.dispatch(t.id)} icon={<Send size={18} aria-hidden="true" />}>
                Dispatch
              </ButtonLink>
            )}
            {t.status === 'planned' && (
              <ButtonLink variant="secondary" to={paths.tripEdit(t.id)} icon={<Pencil size={18} aria-hidden="true" />}>
                Edit plan
              </ButtonLink>
            )}
            {cancellable && (
              <Button
                variant="danger"
                icon={<Ban size={18} aria-hidden="true" />}
                onClick={() => {
                  setError(null);
                  setOpen(true);
                }}
              >
                Cancel trip
              </Button>
            )}
          </div>
        }
      />
      <div className={styles.twoCol}>
        <div className={styles.stack}>
          {t.replanRequired && (
            <Notice tone="critical" title="Re-plan required">
              Amendment {t.replanRequired.amendmentReference} was approved: {t.replanRequired.reason} Review the stops, quantities and times, then save the plan
              again. Dispatch is blocked until you do.
            </Notice>
          )}
          {t.status === 'planned' && (
            <Notice tone="warning" title="Not dispatched">
              No vehicle or driver yet. Drivers don’t see planned trips until you dispatch them.
            </Notice>
          )}
          {t.status === 'dispatched' && driver && <Notice tone="info">Waiting for {driver.firstName} to accept in the driver app.</Notice>}
          {t.status === 'cancelled' && (
            <Notice tone="neutral" title="Trip cancelled">
              {t.cancellationReason}
            </Notice>
          )}
          {t.status === 'delayed' && t.delay && (
            <Notice tone="warning" title="Delay reported by driver">
              {delayReasonLabel[t.delay.reason]} · +{t.delay.minutes} min{t.delay.note ? ` · ${t.delay.note}` : ''}
            </Notice>
          )}

          <Card as="section" aria-labelledby="trip-route">
            <CardHeader
              title="Route and stops"
              titleId="trip-route"
              subtitle={underWay || t.status === 'completed' ? `${done} of ${total} stops done` : undefined}
            />
            <TripStops trip={t} orderById={data.orderById} />
            {underWay && (
              <div style={{ marginTop: 16 }}>
                <p className={styles.muted} style={{ marginBottom: 6 }}>
                  Progress {Math.round(t.progress * 100)}% — reported by the driver, not GPS · ETA {formatClock(t.estimatedArrivalAt, now)}
                </p>
                <ProgressBar value={t.progress} label={`${t.reference} progress`} tone={t.status === 'delayed' ? 'critical' : 'info'} />
              </div>
            )}
          </Card>

          {recorded.length > 0 && (
            <Card as="section" aria-labelledby="trip-deliveries">
              <CardHeader title="Delivery records" titleId="trip-deliveries" count={recorded.length} />
              {recorded.map((s) => {
                const dlv = s.delivery!;
                const o = data.orderById.get(s.orderId);
                return (
                  <div key={s.id} className={styles.block}>
                    <p className={styles.blockTitle}>
                      Stop {s.sequence} · {s.place.name}
                      <StatusChip tone={deliveryOutcomeMeta[dlv.outcome].tone}>{deliveryOutcomeMeta[dlv.outcome].label}</StatusChip>
                    </p>
                    <Facts
                      items={[
                        ['Order', o ? <Link to={paths.order(o.id)}>{o.reference}</Link> : undefined],
                        ['Quantity', o ? `${dlv.quantityDelivered} of ${formatQuantity(s.quantity, o.cargo.unit)}` : `${dlv.quantityDelivered} of ${s.quantity}`],
                        ['Received by', dlv.receivedBy, dlv.outcome === 'failed' ? 'Not received' : 'Not recorded'],
                        ['Reason', dlv.failureReason ? failedReasonLabel[dlv.failureReason] : undefined, '—'],
                        ['Delivered at', formatDateTime(dlv.deliveredAt)],
                        ['Recorded by', `${dlv.recordedBy.name} (${dlv.recordedBy.role})`],
                        ['Notes', dlv.notes, 'None'],
                        [
                          'Evidence',
                          dlv.evidence.length
                            ? dlv.evidence.map((e) => `${e.kind === 'photo' ? 'Photo' : 'Signature'}: ${e.status === 'captured' ? 'captured' : 'capture planned'}`).join(' · ')
                            : undefined,
                          'None',
                        ],
                      ]}
                    />
                  </div>
                );
              })}
            </Card>
          )}

          <Card as="section" aria-labelledby="trip-activity">
            <CardHeader title="Activity" titleId="trip-activity" />
            <TripTimeline history={t.statusHistory} />
          </Card>
        </div>

        <div className={styles.stack}>
          <Card as="section" aria-labelledby="trip-assignment">
            <CardHeader title="Assignment" titleId="trip-assignment" />
            <Facts
              items={[
                ['Vehicle', vehicle ? <Link to={paths.vehicle(vehicle.id)}>{`${vehicle.fleetNumber} · ${vehicle.registration}`}</Link> : undefined, 'Not assigned'],
                ['Type', vehicle ? `${vehicleTypeLabel[vehicle.type]} · ${vehicle.make} ${vehicle.model}` : undefined, '—'],
                ['Driver', driver ? <Link to={paths.driver(driver.id)}>{driverName(driver)}</Link> : undefined, 'Not assigned'],
                ['Driver phone', driver ? <a href={`tel:${driver.phone.replace(/\s/g, '')}`}>{driver.phone}</a> : undefined, '—'],
                ['Dispatched', t.dispatchedAt ? formatDateTime(t.dispatchedAt) : undefined, '—'],
                ['Accepted', t.acceptedAt ? formatDateTime(t.acceptedAt) : undefined, t.status === 'dispatched' ? 'Waiting for driver' : '—'],
              ]}
            />
          </Card>
          <Card as="section" aria-labelledby="trip-plan">
            <CardHeader title="Plan" titleId="trip-plan" />
            <Facts
              items={[
                ['Collection', `${t.origin.name}, ${t.origin.city}`],
                ['Collection contact', t.collectionContact ? `${t.collectionContact.name} · ${t.collectionContact.phone}` : undefined],
                ['Planned departure', formatDateTime(t.plannedDepartureAt)],
                ['Expected arrival', formatDateTime(t.estimatedArrivalAt)],
                ['Distance', t.distanceKm !== undefined ? `${formatNumber(t.distanceKm)} km` : undefined],
                ['Load', weightKnown ? `${formatNumber(weight)} kg` : weight ? `At least ${formatNumber(weight)} kg (some weights missing)` : undefined, 'Weight not provided'],
                ['Notes', t.notes, 'None'],
              ]}
            />
          </Card>
        </div>
      </div>

      <ReasonDialog
        open={open}
        title={`Cancel ${t.reference}?`}
        description={
          t.status === 'planned'
            ? 'The order quantities on this trip go back to “still to plan”.'
            : `${driver ? driverName(driver) : 'The driver'} is unassigned and the trip disappears from their app. The order quantities go back to “still to plan”.`
        }
        label="Reason for cancelling *"
        confirmLabel="Cancel trip"
        pending={cancel.isPending}
        error={error}
        onClose={() => !cancel.isPending && setOpen(false)}
        onConfirm={doCancel}
      />
    </>
  );
}
