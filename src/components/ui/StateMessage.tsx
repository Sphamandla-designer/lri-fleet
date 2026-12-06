import type { ReactNode } from 'react';
import { CircleAlert, Inbox, RefreshCw } from 'lucide-react';
import { cx } from '@/lib/cx';
import { Button } from './Button';
import styles from './StateMessage.module.css';

interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ title, description, icon, action, compact }: EmptyStateProps) {
  return (
    <div className={cx(styles.root, compact && styles.compact)}>
      <div className={styles.icon} aria-hidden="true">
        {icon ?? <Inbox size={22} />}
      </div>
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  compact?: boolean;
}

export function ErrorState({ title = 'Couldn’t load this section', message, onRetry, retrying, compact }: ErrorStateProps) {
  return (
    <div className={cx(styles.root, styles.error, compact && styles.compact)} role="alert">
      <div className={styles.icon} aria-hidden="true">
        <CircleAlert size={22} />
      </div>
      <p className={styles.title}>{title}</p>
      <p className={styles.description}>{message}</p>
      {onRetry && (
        <div className={styles.action}>
          <Button variant="secondary" size="sm" icon={<RefreshCw size={16} aria-hidden="true" />} onClick={onRetry} loading={retrying}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
