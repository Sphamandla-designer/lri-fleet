import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '@/lib/cx';
import styles from './Card.module.css';

interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: 'section' | 'article' | 'div' | 'nav';
  padded?: boolean;
}

export function Card({ as: Tag = 'div', padded = true, className, ...rest }: CardProps) {
  return <Tag className={cx(styles.card, padded && styles.padded, className)} {...rest} />;
}

interface CardHeaderProps {
  title: ReactNode;
  titleId?: string;
  count?: number;
  subtitle?: ReactNode;
  action?: ReactNode;
  level?: 2 | 3;
}

export function CardHeader({ title, titleId, count, subtitle, action, level = 2 }: CardHeaderProps) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className={styles.header}>
      <div>
        <div className={styles.titleGroup}>
          <Heading id={titleId} className={styles.title}>
            {title}
          </Heading>
          {count !== undefined && <span className={styles.count}>{count}</span>}
        </div>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
