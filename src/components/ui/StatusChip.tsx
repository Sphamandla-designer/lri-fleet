import type { ReactNode } from 'react';
import type { Tone } from '@/domain/labels';
import { cx } from '@/lib/cx';
import styles from './StatusChip.module.css';

interface StatusChipProps {
  tone: Tone;
  children: ReactNode;
  /** Optional icon; otherwise a dot. Status is always conveyed by text too. */
  icon?: ReactNode;
}

export function StatusChip({ tone, children, icon }: StatusChipProps) {
  return (
    <span className={cx(styles.chip, styles[tone])}>
      {icon ?? <span className={styles.dot} aria-hidden="true" />}
      {children}
    </span>
  );
}
