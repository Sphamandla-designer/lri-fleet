import { ArrowRight, Info, Route as RouteIcon } from 'lucide-react';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { Card, CardHeader, EmptyState, ProgressBar, RelativeTime, SkeletonList, StatusChip } from '@/components/ui';
import { delayReasonLabel, tripStatusMeta } from '@/domain/labels';
import { sortActiveTrips } from '@/domain/selectors';
import type { Driver, Trip, Vehicle } from '@/domain/types';
import { combineQueries } from '@/lib/combineQueries';
import { formatClock, formatEta } from '@/lib/format';
import { useDrivers, useTrips, useVehicles } from '@/services/queries';
import styles from './Dashboard.module.css';

function TripRow({ trip, vehicle, driver, now }: { trip: Trip; vehicle?: Vehicle; driver?: Driver; now: Date }) {
  const meta = tripStatusMeta[trip.status];
  const pct = Math.round(trip.progress * 100);
  const notDeparted = trip.status === 'loading';
  return (
    <li className={styles.trip}>
      <div className={styles.tripTop}>
        <div className={styles.tripRef}>
          <span className={styles.tripRefText}>{trip.reference}</span>
          <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
        </div>
        <div className={styles.eta}>
          <span className={styles.etaLabel}>ETA </span>
          <span className={styles.etaValue}>{formatClock(trip.estimatedArrivalAt, now)}</span>
        </div>
      </div>
      <p className={styles.route}>
        <span>{trip.origin.city}</span>
        <ArrowRight size={16} className={styles.routeArrow} aria-label="to" />
        <span>
          {trip.stops.at(-1)?.place.city}
          {trip.stops.length > 1 ? ` (${trip.stops.length} stops)` : ''}
        </span>
      </p>
      <p className={styles.tripMeta}>
        {driver ? `${driver.firstName} ${driver.lastName}` : 'Unassigned driver'}
        {' · '}
        {vehicle ? `${vehicle.fleetNumber} (${vehicle.registration})` : 'Unassigned vehicle'}
      </p>
      <div className={styles.progressRow}>
        <ProgressBar
          value={trip.progress}
          label={`${trip.reference} progress`}
          tone={trip.status === 'delayed' ? 'critical' : 'info'}
        />
        <span>
          {notDeparted
            ? 'Not departed'
            : trip.status === 'delivering'
              ? 'At destination'
              : `${pct}% · ${formatEta(trip.estimatedArrivalAt, now)} left`}
        </span>
      </div>
      {trip.status === 'delayed' && trip.delay && (
        <p className={styles.delayLine}>
          Delay: {delayReasonLabel[trip.delay.reason]} · +{trip.delay.minutes} min
          {trip.delay.note ? ` · “${trip.delay.note}”` : ''}
        </p>
      )}
      <p className={styles.tripMeta}>
        Last update <RelativeTime iso={trip.lastStatusUpdateAt} now={now} />
      </p>
    </li>
  );
}

export function ActiveTripsCard({ now, className }: { now: Date; className?: string }) {
  const trips = useTrips();
  const vehicles = useVehicles();
  const drivers = useDrivers();
  const state = combineQueries([trips, vehicles, drivers] as const);
  const active = trips.data ? sortActiveTrips(trips.data) : [];

  return (
    <Card as="section" aria-labelledby="trips-heading" className={className}>
      <CardHeader
        title="Active trips"
        titleId="trips-heading"
        count={trips.data ? active.length : undefined}
        subtitle="Delayed trips first, then by arrival time"
      />
      <QueryBoundary
        state={state}
        errorTitle="Couldn’t load active trips"
        loading={<SkeletonList rows={3} rowHeight={120} label="Loading active trips" />}
        isEmpty={() => active.length === 0}
        empty={
          <EmptyState
            compact
            icon={<RouteIcon size={22} />}
            title="No active trips"
            description="Trips that are loading, in transit or delivering will appear here."
          />
        }
      >
        {([, vehicleList, driverList]) => {
          const vehicleById = new Map(vehicleList.map((v) => [v.id, v]));
          const driverById = new Map(driverList.map((d) => [d.id, d]));
          return (
            <>
              <ul className={styles.rowList} aria-label="Active trips">
                {active.map((t) => (
                  <TripRow
                    key={t.id}
                    trip={t}
                    vehicle={t.vehicleId ? vehicleById.get(t.vehicleId) : undefined}
                    driver={t.driverId ? driverById.get(t.driverId) : undefined}
                    now={now}
                  />
                ))}
              </ul>
              <p className={styles.cardFooterNote}>
                <Info size={14} aria-hidden="true" />
                Progress and status are reported by drivers. GPS tracking is not connected in this prototype.
              </p>
            </>
          );
        }}
      </QueryBoundary>
    </Card>
  );
}
