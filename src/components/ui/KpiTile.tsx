import type { ReactNode } from 'react';
import type { Tone } from '@/domain/labels';
import { cx } from '@/lib/cx';
import { Skeleton } from './Skeleton';
import styles from './KpiTile.module.css';

interface KpiTileProps {
  label: string;
  value?: number | string;
  icon: ReactNode;
  /** Short supporting line, e.g. "2 urgent". */
  context?: ReactNode;
  contextTone?: Tone;
  contextIcon?: ReactNode;
  loading?: boolean;
}

/** A single headline figure. Deliberately not a chart. */
export function KpiTile({ label, value, icon, context, contextTone = 'neutral', contextIcon, loading }: KpiTileProps) {
  return (
    <div className={styles.tile}>
      <div className={styles.top}>
        <span className={styles.label}>{label}</span>
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      </div>
      {loading ? (
        <>
          <Skeleton width={64} height={32} />
          <Skeleton width="70%" height={14} />
        </>
      ) : (
        <>
          <span className={styles.value}>{value}</span>
          <span className={cx(styles.context, styles[contextTone])}>
            {contextIcon && <span aria-hidden="true">{contextIcon}</span>}
            {context}
          </span>
        </>
      )}
    </div>
  );
}
