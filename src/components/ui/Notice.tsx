import type { ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { Tone } from '@/domain/labels';
import { cx } from '@/lib/cx';
import styles from './Notice.module.css';

const ICONS: Record<Tone, ReactNode> = {
  info: <Info size={18} />,
  neutral: <Info size={18} />,
  success: <CircleCheck size={18} />,
  warning: <TriangleAlert size={18} />,
  critical: <CircleAlert size={18} />,
};

interface NoticeProps {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  role?: 'alert' | 'status' | 'note';
  className?: string;
}

/** Inline, non-dismissable message. Used for demo disclaimers and form errors. */
export function Notice({ tone = 'info', title, children, role = 'note', className }: NoticeProps) {
  return (
    <div className={cx(styles.notice, styles[tone], className)} role={role}>
      <span className={styles.icon} aria-hidden="true">
        {ICONS[tone]}
      </span>
      <div className={styles.body}>
        {title && <p className={styles.title}>{title}</p>}
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}
