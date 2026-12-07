import { Check, X } from 'lucide-react';
import { StatusChip } from '@/components/ui';
import { formatQuantity, stopStatusMeta } from '@/domain/labels';
import { orderedStops } from '@/domain/tripWorkflow';
import type { Trip, TransportOrder } from '@/domain/types';
import { cx } from '@/lib/cx';
import { formatDateTime } from '@/lib/format';
import styles from './Trip.module.css';

interface TripStopsProps {
  trip: Trip;
  compact?: boolean;
  /** To show what each stop carries. */
  orderById?: Map<string, TransportOrder>;
}

/** Collection point, then each delivery stop in order, with key times and status. */
export function TripStops({ trip, compact = false, orderById }: TripStopsProps) {
  const departLabel = trip.departedAt ? `Departed ${formatDateTime(trip.departedAt)}` : `Planned ${formatDateTime(trip.plannedDepartureAt)}`;
  const stops = orderedStops(trip);
  return (
    <ol className={styles.stops} aria-label="Route">
      <li className={cx(styles.stop, styles.origin)}>
        <span className={styles.stopMarker} aria-hidden="true">
          <span className={styles.originDot} />
        </span>
        <div>
          <p className={styles.stopLabel}>Collection</p>
          <p className={styles.stopName}>{trip.origin.name}</p>
          <p className={styles.stopMeta}>
            {trip.origin.city}
            {!compact && `, ${trip.origin.province}`} · {departLabel}
          </p>
        </div>
      </li>
      {stops.map((s) => {
        const last = s === stops.at(-1);
        const order = orderById?.get(s.orderId);
        const time = s.delivery
          ? `${s.status === 'failed' ? 'Failed' : 'Delivered'} ${formatDateTime(s.delivery.deliveredAt)}`
          : s.arrivedAt
            ? `Arrived ${formatDateTime(s.arrivedAt)}`
            : s.plannedArrivalAt
              ? `${last ? 'ETA' : 'Planned'} ${formatDateTime(last ? trip.estimatedArrivalAt : s.plannedArrivalAt)}`
              : 'Arrival time not set';
        const meta = stopStatusMeta[s.status];
        return (
          <li
            key={s.id}
            className={cx(
              styles.stop,
              styles.destination,
              s.status === 'delivered' && styles.stopDone,
              s.status === 'failed' && styles.stopFailed,
              s.status === 'cancelled' && styles.stopCancelled,
            )}
          >
            <span className={styles.stopMarker} aria-hidden="true">
              {s.status === 'delivered' ? <Check size={12} /> : s.status === 'failed' ? <X size={12} /> : s.sequence}
            </span>
            <div>
              <div className={styles.stopHead}>
                <p className={styles.stopLabel}>{stops.length > 1 ? `Stop ${s.sequence} of ${stops.length}` : 'Delivery'}</p>
                {s.status !== 'pending' && <StatusChip tone={meta.tone}>{meta.label}</StatusChip>}
              </div>
              <p className={styles.stopName}>{s.place.name}</p>
              <p className={styles.stopMeta}>
                {s.place.city}
                {!compact && `, ${s.place.province}`} · {time}
              </p>
              {order && (
                <p className={styles.stopMeta}>
                  {order.reference} · {formatQuantity(s.quantity, order.cargo.unit)} {order.cargo.description.toLowerCase()}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
