import type { Tone } from '@/domain/labels';
import { cx } from '@/lib/cx';
import styles from './ProgressBar.module.css';

interface ProgressBarProps {
  /** 0–1 */
  value: number;
  label: string;
  tone?: Tone;
}

export function ProgressBar({ value, label, tone = 'info' }: ProgressBarProps) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      className={cx(styles.track, styles[tone])}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      <div className={styles.fill} style={{ width: `${pct}%` }} />
    </div>
  );
}
