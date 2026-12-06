import { SearchX } from 'lucide-react';
import { useParams } from 'react-router';
import { DRIVER_BASE } from '@/app/navigation';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { ButtonLink, Card, CardHeader, EmptyState, SkeletonList, StatusChip } from '@/components/ui';
import { orderStatusMeta } from '@/domain/labels';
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
        const orders = view.ordersFor(trip);
        const vehicle = view.vehicleById.get(trip.vehicleId);
        const isActive = view.trips.active.some((t) => t.id === trip.id);
        const isNext = view.trips.upcoming[0]?.id === trip.id;
        const blocked = trip.status === 'planned' && (view.trips.active.length > 0 || !isNext);
        return (
          <>
            <PageHeader
              title={trip.reference}
              description={`${trip.origin.city} → ${trip.destination.city} · ${formatNumber(trip.distanceKm)} km`}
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

              {trip.delivery && (
                <Card as="section" aria-labelledby="delivery-heading">
                  <CardHeader title="Delivery confirmed" titleId="delivery-heading" />
                  <dl className={styles.facts}>
                    <dt>Received by</dt>
                    <dd>{trip.delivery.receivedBy}</dd>
                    <dt>Confirmed</dt>
                    <dd>{formatDateTime(trip.delivery.confirmedAt)}</dd>
                    {trip.delivery.note && (
                      <>
                        <dt>Note</dt>
                        <dd>{trip.delivery.note}</dd>
                      </>
                    )}
                  </dl>
                </Card>
              )}

              <Card as="section" aria-labelledby="cargo-heading">
                <CardHeader title="Cargo and client" titleId="cargo-heading" />
                {orders.map((o) => {
                  const client = view.clientById.get(o.clientId);
                  return (
                    <div key={o.id} className={styles.orderBlock}>
                      <p className={styles.orderRef}>
                        Order {o.reference} <StatusChip tone={orderStatusMeta[o.status].tone}>{orderStatusMeta[o.status].label}</StatusChip>
                      </p>
                      <dl className={styles.facts}>
                        <dt>Cargo</dt>
                        <dd>{o.cargoDescription}</dd>
                        <dt>Weight</dt>
                        <dd>{formatNumber(o.weightKg)} kg</dd>
                        <dt>Deliver by</dt>
                        <dd>{formatDateTime(o.requestedDeliveryBy)}</dd>
                        {client && (
                          <>
                            <dt>Client</dt>
                            <dd>{client.name}</dd>
                            <dt>Contact</dt>
                            <dd>
                              {client.contactName} · {client.contactPhone}
                            </dd>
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
