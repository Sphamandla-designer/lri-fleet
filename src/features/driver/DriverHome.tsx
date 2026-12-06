import { Route as RouteIcon } from 'lucide-react';
import { AccountMenu } from '@/components/layout/AccountMenu';
import { BrandMark } from '@/components/layout/BrandMark';
import { PageHeader } from '@/components/layout/PageHeader';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { Card, CardHeader, EmptyState, Notice, SkeletonList, StatusChip } from '@/components/ui';
import { tripStatusMeta } from '@/domain/labels';
import { isActiveTrip } from '@/domain/selectors';
import { combineQueries } from '@/lib/combineQueries';
import { formatDateTime } from '@/lib/format';
import { useTrips, useVehicles } from '@/services/queries';
import { useSessionUser } from '@/state/useAuth';
import styles from './DriverHome.module.css';

/**
 * Driver application entry point — a preview only.
 * It reads the same trip and vehicle records as the manager app, filtered to
 * the signed-in driver, to prove the shared data model.
 */
export function DriverHome() {
  const user = useSessionUser();
  const trips = useTrips();
  const vehicles = useVehicles();
  const state = combineQueries([trips, vehicles] as const);
  const firstName = user.displayName.split(' ')[0];

  return (
    <div className={styles.shell}>
      <header className={styles.topBar}>
        <BrandMark subtitle="Driver" />
        <AccountMenu />
      </header>
      <main className={styles.main}>
        <PageHeader title={`Hello, ${firstName}`} />
        <Notice tone="info" title="Driver app preview">
          The full driver experience — trip steps, status updates and proof of delivery — is planned for the next
          stage. This screen only confirms that drivers see the same records as managers.
        </Notice>
        <Card as="section" aria-labelledby="my-trip-heading">
          <CardHeader title="Your current trip" titleId="my-trip-heading" />
          <QueryBoundary
            state={state}
            errorTitle="Couldn’t load your trip"
            loading={<SkeletonList rows={1} rowHeight={140} label="Loading your trip" />}
            isEmpty={([list]) => !list.some((t) => t.driverId === user.driverId && isActiveTrip(t))}
            empty={<EmptyState compact icon={<RouteIcon size={22} />} title="No active trip assigned" />}
          >
            {([list, vehicleList]) => {
              const trip = list.find((t) => t.driverId === user.driverId && isActiveTrip(t))!;
              const vehicle = vehicleList.find((v) => v.id === trip.vehicleId);
              const meta = tripStatusMeta[trip.status];
              return (
                <>
                  <div className={styles.tripTop}>
                    <span className={styles.ref}>{trip.reference}</span>
                    <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                  </div>
                  <dl className={styles.dl}>
                    <dt>From</dt>
                    <dd>{trip.origin.name}, {trip.origin.city}</dd>
                    <dt>To</dt>
                    <dd>{trip.destination.name}, {trip.destination.city}</dd>
                    <dt>ETA</dt>
                    <dd>{formatDateTime(trip.estimatedArrivalAt)}</dd>
                    <dt>Vehicle</dt>
                    <dd>{vehicle ? `${vehicle.fleetNumber} · ${vehicle.registration}` : '—'}</dd>
                  </dl>
                </>
              );
            }}
          </QueryBoundary>
        </Card>
      </main>
    </div>
  );
}
