import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';
import { cx } from '@/lib/cx';
import styles from './IconButton.module.css';

interface BaseProps {
  /** Required: icon-only controls must have an accessible name. */
  label: string;
  icon: ReactNode;
  badgeCount?: number;
  onDark?: boolean;
}

function Badge({ count }: { count?: number }) {
  if (!count) return null;
  return (
    <span className={styles.badge} aria-hidden="true">
      {count > 9 ? '9+' : count}
    </span>
  );
}

export function IconButton({
  label,
  icon,
  badgeCount,
  onDark,
  className,
  type = 'button',
  ...rest
}: BaseProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  return (
    <button
      type={type}
      aria-label={badgeCount ? `${label} (${badgeCount})` : label}
      title={label}
      className={cx(styles.iconButton, onDark && styles.onDark, className)}
      {...rest}
    >
      {icon}
      <Badge count={badgeCount} />
    </button>
  );
}

export function IconLink({ label, icon, badgeCount, onDark, to }: BaseProps & { to: string }) {
  return (
    <Link
      to={to}
      aria-label={badgeCount ? `${label} (${badgeCount})` : label}
      title={label}
      className={cx(styles.iconButton, onDark && styles.onDark)}
    >
      {icon}
      <Badge count={badgeCount} />
    </Link>
  );
}
