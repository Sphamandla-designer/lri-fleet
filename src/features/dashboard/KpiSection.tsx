import { CircleAlert, CircleCheck, ClipboardList, Route as RouteIcon, Truck } from 'lucide-react';
import { ErrorState, KpiTile } from '@/components/ui';
import { buildDashboardSummary } from '@/domain/selectors';
import type { QueryState } from '@/lib/combineQueries';
import { describeError } from '@/services/api/errors';
import type { DashboardRecords } from './useDashboardData';
import styles from './Dashboard.module.css';

const pct = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);

export function KpiSection({ state }: { state: QueryState<DashboardRecords> }) {
  if (state.isError && !state.data) {
    return (
      <section className={styles.kpis} aria-label="Key figures">
        <div className={styles.kpiError}>
          <ErrorState
            title="Couldn’t load key figures"
            message={describeError(state.error)}
            onRetry={state.refetch}
            retrying={state.isFetching}
            compact
          />
        </div>
      </section>
    );
  }

  const loading = !state.data;
  const s = state.data ? buildDashboardSummary(state.data) : undefined;

  return (
    <section className={styles.kpis} aria-label="Key figures" aria-busy={loading}>
      <KpiTile
        label="Fleet vehicles"
        icon={<Truck size={18} />}
        loading={loading}
        value={s?.totalVehicles}
        context={s && (s.totalVehicles ? `${s.vehiclesByStatus.on_trip} on the road` : 'No vehicles yet')}
      />
      <KpiTile
        label="Available now"
        icon={<CircleCheck size={18} />}
        loading={loading}
        value={s?.vehiclesByStatus.available}
        context={s && `${pct(s.vehiclesByStatus.available, s.totalVehicles)}% of fleet`}
        contextTone={s && s.vehiclesByStatus.available === 0 && s.totalVehicles > 0 ? 'warning' : 'neutral'}
      />
      <KpiTile
        label="Active trips"
        icon={<RouteIcon size={18} />}
        loading={loading}
        value={s?.activeTrips}
        context={s && (s.delayedTrips ? `${s.delayedTrips} delayed` : 'All on schedule')}
        contextTone={s?.delayedTrips ? 'critical' : 'neutral'}
        contextIcon={s?.delayedTrips ? <CircleAlert size={14} /> : undefined}
      />
      <KpiTile
        label="Pending orders"
        icon={<ClipboardList size={18} />}
        loading={loading}
        value={s?.pendingOrders}
        context={s && (s.urgentPendingOrders ? `${s.urgentPendingOrders} urgent` : 'None urgent')}
        contextTone={s?.urgentPendingOrders ? 'warning' : 'neutral'}
      />
    </section>
  );
}
