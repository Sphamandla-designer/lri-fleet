import { tripStatusMeta } from '@/domain/labels';
import type { TripStatusChange } from '@/domain/types';
import { formatDateTime } from '@/lib/format';
import styles from './Trip.module.css';

const ROLE = { manager: 'Manager', driver: 'Driver', system: 'System' } as const;

/** Status history, oldest first; the latest entry is highlighted. */
export function TripTimeline({ history }: { history: readonly TripStatusChange[] }) {
  return (
    <ol className={styles.timeline} aria-label="Status history">
      {history.map((h, i) => (
        <li key={`${h.status}-${h.at}-${i}`} className={styles.event}>
          <span className={styles.eventDot} aria-hidden="true" />
          <div>
            <p className={styles.eventTitle}>{tripStatusMeta[h.status].label}</p>
            <p className={styles.eventMeta}>
              <time dateTime={h.at}>{formatDateTime(h.at)}</time> · {h.byName} ({ROLE[h.byRole]})
            </p>
            {h.note && <p className={styles.eventNote}>{h.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
