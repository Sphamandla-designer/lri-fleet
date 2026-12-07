import { paths } from '@/app/paths';
import { EmptyState, StatusChip } from '@/components/ui';
import { tripStatusMeta } from '@/domain/labels';
import type { Trip } from '@/domain/types';
import { formatDateTime } from '@/lib/format';
import { RecordRow } from '../ops/components';
import styles from '../ops/Ops.module.css';

/** Trips for a vehicle or driver, newest first. */
export function TripHistoryList({ trips, describe, label }: { trips: Trip[]; describe: (t: Trip) => string; label: string }) {
  if (!trips.length) return <EmptyState compact title="No trips yet" />;
  return (
    <ul className={styles.list} aria-label={label}>
      {[...trips]
        .sort((a, b) => Date.parse(b.plannedDepartureAt) - Date.parse(a.plannedDepartureAt))
        .map((t) => (
          <li key={t.id}>
            <RecordRow
              to={paths.trip(t.id)}
              top={
                <>
                  <span className={styles.rowTitle}>{t.reference}</span>
                  <StatusChip tone={tripStatusMeta[t.status].tone}>{tripStatusMeta[t.status].label}</StatusChip>
                </>
              }
              main={`${t.origin.city} → ${t.stops.at(-1)?.place.city}`}
              meta={`${formatDateTime(t.plannedDepartureAt)} · ${describe(t)}`}
            />
          </li>
        ))}
    </ul>
  );
}
