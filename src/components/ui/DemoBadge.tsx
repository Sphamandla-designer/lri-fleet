import { FlaskConical } from 'lucide-react';
import styles from './DemoBadge.module.css';

/** Marks fictional sample data or demo-only behaviour wherever it appears. */
export function DemoBadge({ children = 'Fictional demo data' }: { children?: string }) {
  return (
    <span className={styles.badge}>
      <FlaskConical size={14} aria-hidden="true" />
      {children}
    </span>
  );
}
