import { ChevronRight, Package, TriangleAlert } from 'lucide-react';
import { ButtonLink, Card, Notice, ProgressBar, StatusChip } from '@/components/ui';
import { delayReasonLabel, tripStatusMeta } from '@/domain/labels';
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
  const weight = orders.reduce((sum, o) => sum + o.weightKg, 0);
  const client = orders[0] ? view.clientById.get(orders[0].clientId) : undefined;
  const headingId = `trip-card-${trip.id}`;
  const moving = Boolean(trip.departedAt) && trip.status !== 'completed';
  const [timeLabel, timeValue] =
    trip.status === 'planned'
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

      <TripStops trip={trip} compact />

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
            <span>{trip.status === 'delivering' ? 'At destination' : 'Progress (your estimate)'}</span>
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
            <p className={styles.cargoTitle}>{orders.map((o) => o.cargoDescription).join('; ')}</p>
            <p className={styles.muted}>
              {formatNumber(weight)} kg{client ? ` · ${client.name}` : ''}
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
