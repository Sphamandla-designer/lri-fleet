import { RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, DemoBadge } from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { formatLongDate, formatTime, greeting } from '@/lib/format';
import { useSessionUser } from '@/state/useAuth';
import { ActiveTripsCard } from './ActiveTripsCard';
import { AlertsCard } from './AlertsCard';
import { KpiSection } from './KpiSection';
import { RecentActivityCard } from './RecentActivityCard';
import { useDashboardData, useRefreshFleetData } from './useDashboardData';
import { VehicleAvailabilityCard } from './VehicleAvailabilityCard';
import styles from './Dashboard.module.css';

export function DashboardScreen() {
  const user = useSessionUser();
  const now = useNow();
  const summary = useDashboardData();
  const refresh = useRefreshFleetData();
  const updatedAt = Number.isFinite(summary.dataUpdatedAt) ? new Date(summary.dataUpdatedAt) : null;

  return (
    <>
      <PageHeader
        eyebrow={formatLongDate(now)}
        title={greeting(now)}
        description={`Operations overview for ${user.displayName}.`}
        actions={
          <div className={styles.headerActions}>
            <DemoBadge />
            {updatedAt && (
              <span className={styles.updated} aria-live="polite">
                Updated {formatTime(updatedAt)}
              </span>
            )}
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={16} aria-hidden="true" />}
              onClick={() => void refresh()}
              loading={summary.isFetching}
            >
              Refresh
            </Button>
          </div>
        }
      />

      <KpiSection state={summary} />

      <div className={styles.columns}>
        <div className={styles.colMain}>
          <ActiveTripsCard now={now} className={styles.orderTrips} />
          <RecentActivityCard now={now} className={styles.orderActivity} />
        </div>
        <div className={styles.colSide}>
          <AlertsCard now={now} className={styles.orderAlerts} />
          <VehicleAvailabilityCard className={styles.orderFleet} />
        </div>
      </div>
    </>
  );
}
