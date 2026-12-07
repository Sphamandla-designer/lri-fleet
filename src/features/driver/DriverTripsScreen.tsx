import { ChevronRight, ListX } from 'lucide-react';
import { Link } from 'react-router';
import { DRIVER_BASE } from '@/app/navigation';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, EmptyState, SkeletonList, StatusChip } from '@/components/ui';
import { tripStatusMeta } from '@/domain/labels';
import type { Trip } from '@/domain/types';
import { useNow } from '@/hooks/useNow';
import { formatClock } from '@/lib/format';
import { useDriverData } from './useDriverData';
import styles from './Driver.module.css';

function TripGroup({ title, trips, when }: { title: string; trips: Trip[]; when: (t: Trip) => string }) {
  if (!trips.length) return null;
  const id = `group-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={styles.groupTitle}>
        {title} · {trips.length}
      </h2>
      <Card padded={false}>
        <ul className={styles.tripList}>
          {trips.map((t) => {
            const meta = tripStatusMeta[t.status];
            return (
              <li key={t.id}>
                <Link to={`${DRIVER_BASE}/trips/${t.id}`} className={styles.tripLink}>
                  <div>
                    <p className={styles.tripLinkTop}>
                      <span className={styles.tripLinkRef}>{t.reference}</span>
                      <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                    </p>
                    <p className={styles.tripLinkRoute}>
                      {t.origin.city} → {t.stops.at(-1)?.place.city}
                      {t.stops.length > 1 ? ` · ${t.stops.length} stops` : ''}
                    </p>
                    <p className={styles.tripLinkMeta}>{when(t)}</p>
                  </div>
                  <ChevronRight className={styles.chevron} size={20} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}

export function DriverTripsScreen() {
  const now = useNow();
  const state = useDriverData();
  return (
    <>
      <PageHeader title="My trips" />
      <QueryBoundary
        state={state}
        compact={false}
        errorTitle="Couldn’t load your trips"
        loading={
          <Card>
            <SkeletonList rows={4} rowHeight={64} label="Loading your trips" />
          </Card>
        }
        isEmpty={(v) => !v.trips.active.length && !v.trips.upcoming.length && !v.trips.completed.length}
        empty={
          <Card>
            <EmptyState icon={<ListX size={22} />} title="No trips yet" description="Trips assigned to you will be listed here." />
          </Card>
        }
      >
        {(view) => (
          <div className={styles.stack}>
            <TripGroup title="Active" trips={view.trips.active} when={(t) => `ETA ${formatClock(t.estimatedArrivalAt, now)}`} />
            <TripGroup
              title="Upcoming"
              trips={view.trips.upcoming}
              when={(t) => `Departs ${formatClock(t.plannedDepartureAt, now)}`}
            />
            <TripGroup
              title="Completed"
              trips={view.trips.completed}
              when={(t) => `Completed ${formatClock(t.completedAt ?? t.estimatedArrivalAt, now)}`}
            />
          </div>
        )}
      </QueryBoundary>
    </>
  );
}
