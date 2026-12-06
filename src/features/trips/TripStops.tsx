import { MapPin } from 'lucide-react';
import type { Trip } from '@/domain/types';
import { cx } from '@/lib/cx';
import { formatDateTime } from '@/lib/format';
import styles from './Trip.module.css';

/** Origin → destination as two stops with their key times. */
export function TripStops({ trip, compact = false }: { trip: Trip; compact?: boolean }) {
  const departLabel = trip.departedAt ? `Departed ${formatDateTime(trip.departedAt)}` : `Planned ${formatDateTime(trip.plannedDepartureAt)}`;
  const arriveLabel = trip.arrivedAt ? `Arrived ${formatDateTime(trip.arrivedAt)}` : `ETA ${formatDateTime(trip.estimatedArrivalAt)}`;
  return (
    <ol className={styles.stops} aria-label="Route">
      <li className={cx(styles.stop, styles.origin)}>
        <span className={styles.stopMarker} aria-hidden="true">
          <span className={styles.originDot} />
        </span>
        <div>
          <p className={styles.stopLabel}>Pickup</p>
          <p className={styles.stopName}>{trip.origin.name}</p>
          <p className={styles.stopMeta}>
            {trip.origin.city}
            {!compact && `, ${trip.origin.province}`} · {departLabel}
          </p>
        </div>
      </li>
      <li className={cx(styles.stop, styles.destination)}>
        <span className={styles.stopMarker} aria-hidden="true">
          <MapPin size={12} />
        </span>
        <div>
          <p className={styles.stopLabel}>Drop-off</p>
          <p className={styles.stopName}>{trip.destination.name}</p>
          <p className={styles.stopMeta}>
            {trip.destination.city}
            {!compact && `, ${trip.destination.province}`} · {arriveLabel}
          </p>
        </div>
      </li>
    </ol>
  );
}
