import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cx } from '@/lib/cx';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  icon?: ReactNode;
  iconEnd?: ReactNode;
}

function buttonClass({ variant = 'primary', size = 'md', fullWidth }: CommonProps, extra?: string) {
  return cx(styles.button, styles[variant], size !== 'md' && styles[size], fullWidth && styles.fullWidth, extra);
}

export interface ButtonProps extends CommonProps, ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
}

export function Button({
  variant,
  size,
  fullWidth,
  icon,
  iconEnd,
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass({ variant, size, fullWidth }, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className={styles.spinner} aria-hidden="true" /> : icon}
      {children}
      {!loading && iconEnd}
    </button>
  );
}

export interface ButtonLinkProps extends CommonProps, LinkProps {}

/** A navigation link styled as a button. Use for actions that change route. */
export function ButtonLink({ variant, size, fullWidth, icon, iconEnd, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={buttonClass({ variant, size, fullWidth }, className)} {...rest}>
      {icon}
      {children}
      {iconEnd}
    </Link>
  );
}
