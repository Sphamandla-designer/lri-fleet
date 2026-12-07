import { SearchX } from 'lucide-react';
import { useParams } from 'react-router';
import { DRIVER_BASE } from '@/app/navigation';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { ButtonLink, Card, CardHeader, EmptyState, Notice, SkeletonList, StatusChip } from '@/components/ui';
import { deliveryOutcomeMeta, failedReasonLabel, formatQuantity, handlingLabel } from '@/domain/labels';
import { orderedStops } from '@/domain/tripWorkflow';
import type { Trip } from '@/domain/types';
import { useNow } from '@/hooks/useNow';
import { formatDateTime, formatNumber } from '@/lib/format';
import { TripTimeline } from '../trips/TripTimeline';
import { TripSummaryCard } from './TripSummaryCard';
import { useDriverData, type DriverView } from './useDriverData';
import styles from './Driver.module.css';

const back = { to: `${DRIVER_BASE}/trips`, label: 'My trips' };

export function DriverTripScreen() {
  const { tripId } = useParams();
  const now = useNow();
  const state = useDriverData();
  const find = (v: DriverView): Trip | undefined =>
    [...v.trips.active, ...v.trips.upcoming, ...v.trips.completed].find((t) => t.id === tripId);

  return (
    <QueryBoundary
      state={state}
      compact={false}
      errorTitle="Couldn’t load this trip"
      loading={
        <>
          <PageHeader title="Trip" back={back} />
          <Card>
            <SkeletonList rows={3} rowHeight={80} label="Loading trip" />
          </Card>
        </>
      }
      isEmpty={(v) => !find(v)}
      empty={
        <>
          <PageHeader title="Trip not found" back={back} />
          <Card>
            <EmptyState
              icon={<SearchX size={22} />}
              title="This trip isn’t assigned to you"
              description="It may have been reassigned or cancelled."
              action={<ButtonLink to={back.to}>Back to my trips</ButtonLink>}
            />
          </Card>
        </>
      }
    >
      {(view) => {
        const trip = find(view)!;
        const vehicle = trip.vehicleId ? view.vehicleById.get(trip.vehicleId) : undefined;
        const isActive = view.trips.active.some((t) => t.id === trip.id);
        const isNext = view.trips.upcoming[0]?.id === trip.id;
        // Accepting is always possible; starting waits for the current trip.
        const blocked = trip.status === 'accepted' && (view.trips.active.length > 0 || !isNext);
        const recorded = orderedStops(trip).filter((st) => st.delivery);
        const finalCity = trip.stops.at(-1)?.place.city;
        return (
          <>
            <PageHeader
              title={trip.reference}
              description={`${trip.origin.city} → ${finalCity}${trip.stops.length > 1 ? ` · ${trip.stops.length} stops` : ''}${trip.distanceKm ? ` · ${formatNumber(trip.distanceKm)} km` : ''}`}
              back={back}
            />
            <div className={styles.stack}>
              {trip.status !== 'completed' && trip.status !== 'cancelled' && (
                <TripSummaryCard
                  trip={trip}
                  view={view}
                  now={now}
                  heading={isActive ? 'Current trip' : 'Upcoming trip'}
                  actionable={!blocked}
                  blockedReason={
                    blocked
                      ? view.trips.active.length
                        ? `You can start this after completing ${view.trips.active[0]!.reference}.`
                        : 'Start your earlier trips first.'
                      : undefined
                  }
                />
              )}

              {trip.notes && (
                <Notice tone="info" title="Notes from your fleet manager">
                  {trip.notes}
                </Notice>
              )}

              {recorded.length > 0 && (
                <Card as="section" aria-labelledby="delivery-heading">
                  <CardHeader title="Deliveries recorded" titleId="delivery-heading" />
                  {recorded.map((st) => {
                    const d = st.delivery!;
                    const meta = deliveryOutcomeMeta[d.outcome];
                    return (
                      <div key={st.id} className={styles.orderBlock}>
                        <p className={styles.orderRef}>
                          Stop {st.sequence} · {st.place.name} <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                        </p>
                        <dl className={styles.facts}>
                          {d.receivedBy && (
                            <>
                              <dt>Received by</dt>
                              <dd>{d.receivedBy}</dd>
                            </>
                          )}
                          <dt>Quantity</dt>
                          <dd>
                            {d.quantityDelivered} of {st.quantity}
                          </dd>
                          {d.failureReason && (
                            <>
                              <dt>Reason</dt>
                              <dd>{failedReasonLabel[d.failureReason]}</dd>
                            </>
                          )}
                          <dt>Recorded</dt>
                          <dd>{formatDateTime(d.recordedAt)}</dd>
                          {d.notes && (
                            <>
                              <dt>Note</dt>
                              <dd>{d.notes}</dd>
                            </>
                          )}
                          <dt>Photo / signature</dt>
                          <dd>Capture planned — not yet available</dd>
                        </dl>
                      </div>
                    );
                  })}
                </Card>
              )}

              <Card as="section" aria-labelledby="cargo-heading">
                <CardHeader title="Cargo by stop" titleId="cargo-heading" />
                {orderedStops(trip).map((st) => {
                  const o = view.orderById.get(st.orderId);
                  const client = o ? view.clientById.get(o.clientId) : undefined;
                  return (
                    <div key={st.id} className={styles.orderBlock}>
                      <p className={styles.orderRef}>
                        Stop {st.sequence} · {st.place.name}, {st.place.city}
                      </p>
                      <dl className={styles.facts}>
                        {o && (
                          <>
                            <dt>Cargo</dt>
                            <dd>
                              {formatQuantity(st.quantity, o.cargo.unit)} {o.cargo.description.toLowerCase()}
                            </dd>
                          </>
                        )}
                        <dt>Weight</dt>
                        <dd>{st.weightKg !== undefined ? `${formatNumber(st.weightKg)} kg` : 'Not provided'}</dd>
                        {o && o.cargo.handling.length > 0 && (
                          <>
                            <dt>Handling</dt>
                            <dd>{o.cargo.handling.map((h) => handlingLabel[h]).join(', ')}</dd>
                          </>
                        )}
                        {o && (
                          <>
                            <dt>Deliver by</dt>
                            <dd>{formatDateTime(o.requiredDeliveryBy)}</dd>
                          </>
                        )}
                        {st.place.street && (
                          <>
                            <dt>Address</dt>
                            <dd>
                              {st.place.street}
                              {st.place.suburb ? `, ${st.place.suburb}` : ''}, {st.place.city}
                            </dd>
                          </>
                        )}
                        {st.contact && (
                          <>
                            <dt>Site contact</dt>
                            <dd>
                              {st.contact.name} · <a href={`tel:${st.contact.phone.replace(/\s/g, '')}`}>{st.contact.phone}</a>
                            </dd>
                          </>
                        )}
                        {client && (
                          <>
                            <dt>Client</dt>
                            <dd>
                              {client.name}
                              {o?.reference ? ` · ${o.reference}` : ''}
                            </dd>
                          </>
                        )}
                        {o?.specialInstructions && (
                          <>
                            <dt>Instructions</dt>
                            <dd>{o.specialInstructions}</dd>
                          </>
                        )}
                      </dl>
                    </div>
                  );
                })}
              </Card>

              {vehicle && (
                <Card as="section" aria-labelledby="trip-vehicle-heading">
                  <CardHeader title="Vehicle" titleId="trip-vehicle-heading" />
                  <dl className={styles.facts}>
                    <dt>Fleet number</dt>
                    <dd>{vehicle.fleetNumber}</dd>
                    <dt>Registration</dt>
                    <dd>{vehicle.registration}</dd>
                    <dt>Model</dt>
                    <dd>
                      {vehicle.make} {vehicle.model}
                    </dd>
                  </dl>
                </Card>
              )}

              <Card as="section" aria-labelledby="history-heading">
                <CardHeader title="Status history" titleId="history-heading" />
                <TripTimeline history={trip.statusHistory} />
              </Card>
            </div>
          </>
        );
      }}
    </QueryBoundary>
  );
}
