import type { LucideIcon } from 'lucide-react';
import { Ban, Building2, Check, CircleAlert, CircleCheck, CircleX, ClipboardCheck, ClipboardPen, ClipboardPlus, Gauge, History, Inbox, MapPinCheck, PackageCheck, PackageOpen, Play, Route as RouteIcon, Send, ThumbsUp, UserPen, Wrench, FilePen, FileCheck, FileX, PackageMinus, RouteOff, Truck, UserCheck, TriangleAlert, IdCard, ShieldCheck } from 'lucide-react';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { Card, CardHeader, EmptyState, RelativeTime, SkeletonList } from '@/components/ui';
import type { ActivityType } from '@/domain/types';
import { fromQuery } from '@/lib/combineQueries';
import { useActivity } from '@/services/queries';
import styles from './Dashboard.module.css';

const ICON: Record<ActivityType, LucideIcon> = {
  client_created: Building2,
  client_updated: Building2,
  order_created: ClipboardPlus,
  order_submitted: Inbox,
  order_confirmed: ClipboardCheck,
  order_updated: ClipboardPen,
  order_cancelled: Ban,
  order_delivered: CircleCheck,
  trip_planned: RouteIcon,
  trip_updated: RouteIcon,
  trip_accepted: ThumbsUp,
  trip_cancelled: Ban,
  stop_delivered: PackageCheck,
  stop_failed: CircleX,
  driver_updated: UserPen,
  trip_dispatched: Send,
  trip_loading: PackageOpen,
  trip_departed: RouteIcon,
  trip_progress: Gauge,
  trip_resumed: Play,
  trip_arrived: MapPinCheck,
  trip_delayed: CircleAlert,
  trip_completed: PackageCheck,
  vehicle_status_changed: Wrench,
  alert_acknowledged: Check,
  order_amendment_requested: FilePen,
  order_amendment_approved: FileCheck,
  order_amendment_rejected: FileX,
  order_closed_short: PackageMinus,
  trip_replan_required: RouteOff,
  vehicle_assigned: Truck,
  driver_assigned: UserCheck,
  delivery_exception: TriangleAlert,
  driver_licence_updated: IdCard,
  compliance_rules_updated: ShieldCheck,
};

const ROLE_LABEL = { manager: 'Manager', driver: 'Driver', client: 'Client', system: 'System' } as const;

export function RecentActivityCard({ now, className }: { now: Date; className?: string }) {
  const activity = useActivity(6);

  return (
    <Card as="section" aria-labelledby="activity-heading" className={className}>
      <CardHeader title="Recent activity" titleId="activity-heading" />
      <QueryBoundary
        state={fromQuery(activity)}
        errorTitle="Couldn’t load recent activity"
        loading={<SkeletonList rows={4} rowHeight={44} label="Loading recent activity" />}
        isEmpty={(list) => list.length === 0}
        empty={
          <EmptyState
            compact
            icon={<History size={22} />}
            title="No recent activity"
            description="Order, trip and vehicle updates from managers and drivers will appear here."
          />
        }
      >
        {(list) => (
          <ul className={styles.rowList} aria-label="Recent activity">
            {list.map((event) => {
              const Icon = ICON[event.type];
              return (
                <li key={event.id} className={styles.activity}>
                  <span className={styles.activityIcon} aria-hidden="true">
                    <Icon size={16} />
                  </span>
                  <div>
                    <p className={styles.activityMessage}>{event.message}</p>
                    <p className={styles.activityMeta}>
                      {event.actorName} · {ROLE_LABEL[event.actorRole]} · <RelativeTime iso={event.occurredAt} now={now} />
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </QueryBoundary>
    </Card>
  );
}
