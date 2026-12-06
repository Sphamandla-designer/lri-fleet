import { Check, CircleAlert, Info, TriangleAlert } from 'lucide-react';
import { Button, RelativeTime, StatusChip } from '@/components/ui';
import { alertSeverityMeta } from '@/domain/labels';
import type { AlertSeverity, OperationalAlert } from '@/domain/types';
import { cx } from '@/lib/cx';
import { formatDateTime } from '@/lib/format';
import styles from './AlertItem.module.css';

const ICON: Record<AlertSeverity, typeof Info> = {
  critical: CircleAlert,
  warning: TriangleAlert,
  info: Info,
};

interface AlertItemProps {
  alert: OperationalAlert;
  now: Date;
  onAcknowledge?: (id: string) => void;
  acknowledging?: boolean;
  error?: string | null;
}

export function AlertItem({ alert, now, onAcknowledge, acknowledging, error }: AlertItemProps) {
  const meta = alertSeverityMeta[alert.severity];
  const Icon = ICON[alert.severity];
  const acknowledged = Boolean(alert.acknowledgedAt);
  return (
    <li className={cx(styles.item, styles[alert.severity], acknowledged && styles.acknowledged)}>
      <span className={styles.icon} aria-hidden="true">
        <Icon size={20} />
      </span>
      <div className={styles.body}>
        <div className={styles.meta}>
          <StatusChip tone={acknowledged ? 'neutral' : meta.tone}>{meta.label}</StatusChip>
          <RelativeTime iso={alert.createdAt} now={now} />
        </div>
        <h3 className={styles.title}>{alert.title}</h3>
        <p className={styles.message}>{alert.message}</p>
        {(onAcknowledge || acknowledged) && (
          <div className={styles.footer}>
            {acknowledged ? (
              <p className={styles.ackNote}>
                <Check size={16} aria-hidden="true" />
                Acknowledged by {alert.acknowledgedBy} · {formatDateTime(alert.acknowledgedAt!)}
              </p>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                icon={<Check size={16} aria-hidden="true" />}
                loading={acknowledging}
                onClick={() => onAcknowledge?.(alert.id)}
                aria-label={`Acknowledge: ${alert.title}`}
              >
                Acknowledge
              </Button>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
