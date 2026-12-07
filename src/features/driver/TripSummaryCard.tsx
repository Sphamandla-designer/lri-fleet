import { ChevronRight, Package, TriangleAlert } from 'lucide-react';
import { ButtonLink, Card, Notice, ProgressBar, StatusChip } from '@/components/ui';
import { delayReasonLabel, formatQuantity, tripStatusMeta } from '@/domain/labels';
import { currentStop, stopCounts } from '@/domain/tripWorkflow';
import type { Trip } from '@/domain/types';
import { formatClock, formatNumber } from '@/lib/format';
import { DRIVER_BASE } from '@/app/navigation';
import { TripStops } from '../trips/TripStops';
import { TripActions } from './TripActions';
import type { DriverView } from './useDriverData';
import styles from './Driver.module.css';

interface TripSummaryCardProps {
  trip: Trip;
  view: DriverView;
  now: Date;
  heading: string;
  /** Show controls (false for a next trip while another is active). */
  actionable: boolean;
  blockedReason?: string;
}

/** The driver's current or next trip with its next step. */
export function TripSummaryCard({ trip, view, now, heading, actionable, blockedReason }: TripSummaryCardProps) {
  const meta = tripStatusMeta[trip.status];
  const orders = view.ordersFor(trip);
  const weights = trip.stops.filter((s) => s.status !== 'cancelled').map((s) => s.weightKg);
  const weight = weights.every((w) => w !== undefined) ? weights.reduce<number>((a, w) => a + (w ?? 0), 0) : undefined;
  const clients = [...new Set(orders.map((o) => view.clientById.get(o.clientId)?.name).filter(Boolean))];
  const stop = currentStop(trip);
  const counts = stopCounts(trip);
  const headingId = `trip-card-${trip.id}`;
  const moving = Boolean(trip.departedAt) && trip.status !== 'completed';
  const [timeLabel, timeValue] =
    trip.status === 'dispatched' || trip.status === 'accepted'
      ? ['Departs', trip.plannedDepartureAt]
      : trip.arrivedAt
        ? ['Arrived', trip.arrivedAt]
        : ['ETA', trip.estimatedArrivalAt];

  return (
    <Card as="section" aria-labelledby={headingId}>
      <div className={styles.tripHead}>
        <div>
          <h2 id={headingId} className={styles.eyebrow}>
            {heading}
          </h2>
          <p className={styles.tripRef}>
            {trip.reference}
            <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
          </p>
        </div>
        <div className={styles.etaBlock}>
          <p className={styles.eyebrow}>{timeLabel}</p>
          <p className={styles.etaTime}>{formatClock(timeValue, now)}</p>
        </div>
      </div>

      {trip.status === 'dispatched' && (
        <div className={styles.section}>
          <Notice tone="info" title="New trip assigned">
            Your fleet manager dispatched this trip to you. Accept it to confirm you’ll take it.
          </Notice>
        </div>
      )}

      <TripStops trip={trip} compact orderById={view.orderById} />

      {trip.status === 'delayed' && trip.delay && (
        <div className={styles.section}>
          <Notice tone="warning" title="Delay reported">
            {delayReasonLabel[trip.delay.reason]} · +{trip.delay.minutes} min
            {trip.delay.note ? ` · ${trip.delay.note}` : ''}
          </Notice>
        </div>
      )}

      {moving && (
        <div className={styles.progressLine}>
          <div className={styles.progressLabel}>
            <span>
              {trip.status === 'delivering' && stop
                ? `At stop ${stop.sequence} of ${counts.total}`
                : counts.total > 1
                  ? `${counts.done} of ${counts.total} stops done · progress (your estimate)`
                  : 'Progress (your estimate)'}
            </span>
            <span>{Math.round(trip.progress * 100)}%</span>
          </div>
          <ProgressBar
            value={trip.progress}
            label={`${trip.reference} progress`}
            tone={trip.status === 'delayed' ? 'critical' : 'info'}
          />
        </div>
      )}

      {orders.length > 0 && (
        <div className={styles.cargo}>
          <Package size={18} aria-hidden="true" />
          <div>
            <p className={styles.cargoTitle}>
              {orders
                .map((o) => {
                  const qty = trip.stops.filter((s) => s.orderId === o.id).reduce((a, s) => a + s.quantity, 0);
                  return `${formatQuantity(qty, o.cargo.unit)} ${o.cargo.description.toLowerCase()}`;
                })
                .join('; ')}
            </p>
            <p className={styles.muted}>
              {weight !== undefined ? `${formatNumber(weight)} kg` : 'Weight not provided'}
              {clients.length ? ` · ${clients.join(', ')}` : ''}
            </p>
          </div>
        </div>
      )}

      {actionable ? (
        <TripActions trip={trip} />
      ) : (
        blockedReason && (
          <p className={styles.blocked}>
            <TriangleAlert size={16} aria-hidden="true" />
            {blockedReason}
          </p>
        )
      )}

      <div className={styles.detailsLink}>
        <ButtonLink to={`${DRIVER_BASE}/trips/${trip.id}`} variant="ghost" fullWidth iconEnd={<ChevronRight size={18} aria-hidden="true" />}>
          Trip details
        </ButtonLink>
      </div>
    </Card>
  );
}
