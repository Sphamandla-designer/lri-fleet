import { Truck } from 'lucide-react';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { Card, CardHeader, EmptyState, SkeletonList } from '@/components/ui';
import { vehicleStatusMeta } from '@/domain/labels';
import { countVehiclesByStatus, VEHICLE_STATUS_ORDER } from '@/domain/selectors';
import type { VehicleStatus } from '@/domain/types';
import { fromQuery } from '@/lib/combineQueries';
import { useVehicles } from '@/services/queries';
import styles from './Dashboard.module.css';

const SWATCH: Record<VehicleStatus, string> = {
  available: styles.available!,
  on_trip: styles.onTrip!,
  maintenance: styles.maintenance!,
  out_of_service: styles.outOfService!,
};

export function VehicleAvailabilityCard({ className }: { className?: string }) {
  const vehicles = useVehicles();

  return (
    <Card as="section" aria-labelledby="availability-heading" className={className}>
      <CardHeader title="Vehicle availability" titleId="availability-heading" />
      <QueryBoundary
        state={fromQuery(vehicles)}
        errorTitle="Couldn’t load vehicles"
        loading={<SkeletonList rows={2} rowHeight={40} label="Loading vehicle availability" />}
        isEmpty={(list) => list.length === 0}
        empty={
          <EmptyState
            compact
            icon={<Truck size={22} />}
            title="No vehicles registered"
            description="Vehicle availability will show once vehicles are added to the fleet."
          />
        }
      >
        {(list) => {
          const counts = countVehiclesByStatus(list);
          const total = list.length;
          const share = (n: number) => Math.round((n / total) * 100);
          return (
            <>
              <p className={styles.availHeadline}>
                <span className={styles.availValue}>
                  {counts.available} of {total}
                </span>
                <span className={styles.availLabel}>vehicles available for dispatch</span>
              </p>
              {/* Decorative summary; the legend below carries the same figures as text. */}
              <div className={styles.stackBar} aria-hidden="true">
                {VEHICLE_STATUS_ORDER.filter((s) => counts[s] > 0).map((s) => (
                  <div
                    key={s}
                    className={`${styles.segment} ${SWATCH[s]}`}
                    style={{ flexGrow: counts[s] }}
                    title={`${vehicleStatusMeta[s].label}: ${counts[s]} (${share(counts[s])}%)`}
                  />
                ))}
              </div>
              <ul className={styles.legend} aria-label="Vehicles by status">
                {VEHICLE_STATUS_ORDER.map((s) => (
                  <li key={s} className={styles.legendRow}>
                    <span className={`${styles.swatch} ${SWATCH[s]}`} aria-hidden="true" />
                    <span>{vehicleStatusMeta[s].label}</span>
                    <span className={styles.legendCount}>{counts[s]}</span>
                    <span className={styles.legendPct}>{share(counts[s])}%</span>
                  </li>
                ))}
              </ul>
            </>
          );
        }}
      </QueryBoundary>
    </Card>
  );
}
