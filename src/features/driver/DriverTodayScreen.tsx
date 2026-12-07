import { CalendarCheck, Truck } from 'lucide-react';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardHeader, DemoBadge, EmptyState, SkeletonList, StatusChip } from '@/components/ui';
import { expiryStatus } from '@/domain/compliance';
import { useNow } from '@/hooks/useNow';
import { formatDate, formatLongDate, greeting } from '@/lib/format';
import { useSessionUser } from '@/state/useAuth';
import { TripSummaryCard } from './TripSummaryCard';
import { useDriverData } from './useDriverData';
import styles from './Driver.module.css';

export function DriverTodayScreen() {
  const user = useSessionUser();
  const now = useNow();
  const state = useDriverData();
  const firstName = user.displayName.split(' ')[0];

  return (
    <>
      <PageHeader
        eyebrow={formatLongDate(now)}
        title={`${greeting(now)}, ${firstName}`}
        description={<span className={styles.headerMeta}><DemoBadge /></span>}
      />
      <QueryBoundary
        state={state}
        compact={false}
        errorTitle="Couldn’t load your trips"
        loading={
          <Card>
            <SkeletonList rows={3} rowHeight={72} label="Loading your trips" />
          </Card>
        }
        isEmpty={(v) => !v.trips.active.length && !v.trips.upcoming.length}
        empty={
          <Card>
            <EmptyState
              icon={<CalendarCheck size={22} />}
              title="No trips assigned"
              description="When your fleet manager dispatches a trip to you, it will appear here."
            />
          </Card>
        }
      >
        {(view) => {
          const current = view.trips.active[0];
          const next = view.trips.upcoming[0];
          const vehicleId = current?.vehicleId ?? next?.vehicleId;
          const vehicle = vehicleId ? view.vehicleById.get(vehicleId) : undefined;
          const disc = vehicle ? expiryStatus(vehicle.licenceDiscExpiry, now) : undefined;
          return (
            <div className={styles.stack}>
              {current && <TripSummaryCard trip={current} view={view} now={now} heading="Current trip" actionable />}
              {next && (
                <TripSummaryCard
                  trip={next}
                  view={view}
                  now={now}
                  heading="Next trip"
                  actionable={!current || next.status === 'dispatched'}
                  blockedReason={current && next.status !== 'dispatched' ? `You can start this after completing ${current.reference}.` : undefined}
                />
              )}
              {vehicle && disc && (
                <Card as="section" aria-labelledby="vehicle-heading">
                  <CardHeader title="Your vehicle" titleId="vehicle-heading" />
                  <dl className={styles.facts}>
                    <dt>Vehicle</dt>
                    <dd className={styles.factWithChip}>
                      <Truck size={16} aria-hidden="true" />
                      {vehicle.fleetNumber} · {vehicle.registration}
                    </dd>
                    <dt>Model</dt>
                    <dd>
                      {vehicle.make} {vehicle.model}
                    </dd>
                    <dt>Licence disc</dt>
                    <dd className={styles.factWithChip}>
                      {formatDate(vehicle.licenceDiscExpiry)}
                      <StatusChip tone={disc.tone}>{disc.label}</StatusChip>
                    </dd>
                  </dl>
                </Card>
              )}
            </div>
          );
        }}
      </QueryBoundary>
    </>
  );
}
