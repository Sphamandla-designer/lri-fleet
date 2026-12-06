import { Truck } from 'lucide-react';
import { Link } from 'react-router';
import { cx } from '@/lib/cx';
import styles from './BrandMark.module.css';

export function BrandMark({ to, inverse, subtitle }: { to?: string; inverse?: boolean; subtitle?: string }) {
  const content = (
    <>
      <span className={styles.mark} aria-hidden="true">
        <Truck size={18} />
      </span>
      <span>
        <span className={styles.name}>LRI Fleet</span>
        {subtitle && <span className={styles.sub}>{subtitle}</span>}
      </span>
    </>
  );
  const className = cx(styles.brand, inverse && styles.inverse);
  return to ? (
    <Link to={to} className={className} aria-label="LRI Fleet home">
      {content}
    </Link>
  ) : (
    <span className={className}>{content}</span>
  );
}
