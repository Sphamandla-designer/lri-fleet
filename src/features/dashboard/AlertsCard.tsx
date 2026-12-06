import { ChevronRight, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { MANAGER_BASE } from '@/app/navigation';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { Card, CardHeader, EmptyState, SkeletonList } from '@/components/ui';
import { openAlerts } from '@/domain/selectors';
import { fromQuery } from '@/lib/combineQueries';
import { useAlerts } from '@/services/queries';
import { AlertItem } from '../alerts/AlertItem';
import { useAlertAcknowledge } from '../alerts/useAlertAcknowledge';
import styles from './Dashboard.module.css';

const MAX_VISIBLE = 4;

export function AlertsCard({ now, className }: { now: Date; className?: string }) {
  const alerts = useAlerts();
  const ack = useAlertAcknowledge();
  const open = alerts.data ? openAlerts(alerts.data) : [];

  return (
    <Card as="section" aria-labelledby="alerts-heading" className={className}>
      <CardHeader
        title="Operational alerts"
        titleId="alerts-heading"
        count={alerts.data ? open.length : undefined}
        action={
          alerts.data && alerts.data.length > 0 ? (
            <Link to={`${MANAGER_BASE}/more/notifications`} className={styles.viewAll}>
              View all
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          ) : undefined
        }
      />
      <QueryBoundary
        state={fromQuery(alerts)}
        errorTitle="Couldn’t load alerts"
        loading={<SkeletonList rows={3} rowHeight={88} label="Loading alerts" />}
        isEmpty={() => open.length === 0}
        empty={
          <EmptyState
            compact
            icon={<ShieldCheck size={22} />}
            title="No open alerts"
            description="Delays, compliance and maintenance issues will appear here."
          />
        }
      >
        {() => (
          <ul aria-label="Open alerts">
            {open.slice(0, MAX_VISIBLE).map((alert) => (
              <AlertItem
                key={alert.id}
                alert={alert}
                now={now}
                onAcknowledge={ack.acknowledge}
                acknowledging={ack.isAcknowledging(alert.id)}
                error={ack.errorFor(alert.id)}
              />
            ))}
          </ul>
        )}
      </QueryBoundary>
    </Card>
  );
}
