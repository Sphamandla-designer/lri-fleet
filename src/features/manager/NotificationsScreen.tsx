import { ShieldCheck } from 'lucide-react';
import { MANAGER_BASE } from '@/app/navigation';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardHeader, EmptyState, SkeletonList } from '@/components/ui';
import { openAlerts } from '@/domain/selectors';
import { useNow } from '@/hooks/useNow';
import { fromQuery } from '@/lib/combineQueries';
import { useAlerts } from '@/services/queries';
import { AlertItem } from '../alerts/AlertItem';
import { useAlertAcknowledge } from '../alerts/useAlertAcknowledge';
import styles from './MoreScreen.module.css';

export function NotificationsScreen() {
  const now = useNow();
  const alerts = useAlerts();
  const ack = useAlertAcknowledge();

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Operational alerts for the fleet. Acknowledging an alert records who reviewed it."
        back={{ to: `${MANAGER_BASE}/more`, label: 'More' }}
      />
      <QueryBoundary
        state={fromQuery(alerts)}
        compact={false}
        errorTitle="Couldn’t load notifications"
        loading={
          <Card>
            <SkeletonList rows={4} rowHeight={88} label="Loading notifications" />
          </Card>
        }
        isEmpty={(list) => list.length === 0}
        empty={
          <Card>
            <EmptyState
              icon={<ShieldCheck size={22} />}
              title="No notifications"
              description="Delays, compliance and maintenance alerts will appear here."
            />
          </Card>
        }
      >
        {(list) => {
          const open = openAlerts(list);
          const acknowledged = list
            .filter((a) => a.acknowledgedAt)
            .sort((a, b) => Date.parse(b.acknowledgedAt!) - Date.parse(a.acknowledgedAt!));
          return (
            <div className={styles.stack}>
              <Card as="section" aria-labelledby="open-heading">
                <CardHeader title="Needs attention" titleId="open-heading" count={open.length} />
                {open.length === 0 ? (
                  <EmptyState compact icon={<ShieldCheck size={22} />} title="All alerts acknowledged" />
                ) : (
                  <ul aria-label="Open alerts">
                    {open.map((a) => (
                      <AlertItem
                        key={a.id}
                        alert={a}
                        now={now}
                        onAcknowledge={ack.acknowledge}
                        acknowledging={ack.isAcknowledging(a.id)}
                        error={ack.errorFor(a.id)}
                      />
                    ))}
                  </ul>
                )}
              </Card>
              {acknowledged.length > 0 && (
                <Card as="section" aria-labelledby="ack-heading">
                  <CardHeader title="Acknowledged" titleId="ack-heading" count={acknowledged.length} />
                  <ul aria-label="Acknowledged alerts">
                    {acknowledged.map((a) => (
                      <AlertItem key={a.id} alert={a} now={now} />
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          );
        }}
      </QueryBoundary>
    </>
  );
}
