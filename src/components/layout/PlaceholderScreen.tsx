import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card, StatusChip } from '../ui';
import { PageHeader } from './PageHeader';
import styles from './PlaceholderScreen.module.css';

interface PlaceholderScreenProps {
  title: string;
  icon: LucideIcon;
  description: string;
  plannedScope: string[];
  back?: { to: string; label: string };
  /** Extra context, e.g. integration notes or a link to related data. */
  children?: ReactNode;
}

/**
 * Clearly labelled holding screen for sections scheduled for a later stage.
 * It contains no controls that pretend to work.
 */
export function PlaceholderScreen({ title, icon: Icon, description, plannedScope, back, children }: PlaceholderScreenProps) {
  return (
    <>
      <PageHeader title={title} back={back} />
      <Card as="section" className={styles.card} aria-labelledby="placeholder-heading">
        <div className={styles.intro}>
          <span className={styles.icon} aria-hidden="true">
            <Icon size={24} />
          </span>
          <div>
            <div className={styles.status}>
              <StatusChip tone="neutral">Planned — not yet built</StatusChip>
            </div>
            <h2 id="placeholder-heading" className="visually-hidden">
              About this section
            </h2>
            <p className={styles.lead}>{description}</p>
          </div>
        </div>
        <div>
          <h3 className={styles.listTitle}>Planned scope</h3>
          <ul className={styles.list}>
            {plannedScope.map((item) => (
              <li key={item}>
                <span className={styles.bullet} aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        {children}
      </Card>
    </>
  );
}
