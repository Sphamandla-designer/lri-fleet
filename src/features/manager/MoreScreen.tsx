import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { managerMoreNav } from '@/app/navigation';
import { AccountCard } from '@/components/layout/AccountCard';
import { PageHeader } from '@/components/layout/PageHeader';
import { PrototypeTools } from '@/components/prototype/PrototypeTools';
import { Card, StatusChip } from '@/components/ui';
import styles from './MoreScreen.module.css';

export function MoreScreen() {

  return (
    <>
      <PageHeader title="More" />
      <div className={styles.stack}>
        <Card as="nav" padded={false} aria-label="More sections">
          <ul className={styles.list}>
            {managerMoreNav.map((item) => (
              <li key={item.id}>
                <Link to={item.path} className={styles.row}>
                  <span className={styles.rowIcon} aria-hidden="true">
                    <item.icon size={20} />
                  </span>
                  <span className={styles.rowText}>
                    <span className={styles.rowLabel}>{item.label}</span>
                    <span className={styles.rowDesc}>{item.description}</span>
                  </span>
                  {item.planned && <StatusChip tone="neutral">Planned</StatusChip>}
                  <ChevronRight className={styles.chevron} size={20} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <AccountCard />

        <PrototypeTools />
      </div>
    </>
  );
}
