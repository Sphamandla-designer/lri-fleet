import { ChevronRight, ClipboardList, Truck } from 'lucide-react';
import { Link } from 'react-router';
import { Notice, StatusChip } from '@/components/ui';
import { AuthLayout } from './AuthLayout';
import styles from './WelcomeScreen.module.css';

const ROLES = [
  {
    role: 'manager',
    title: 'Fleet Manager',
    description: 'Monitor the fleet, orders and active trips.',
    icon: ClipboardList,
    chip: null,
  },
  {
    role: 'driver',
    title: 'Driver',
    description: 'Assigned trips and status updates.',
    icon: Truck,
    chip: 'Preview',
  },
] as const;

export function WelcomeScreen() {
  return (
    <AuthLayout
      title="Fleet operations, in one place."
      subtitle="Plan transport orders, dispatch trips and keep managers and drivers working from the same records."
    >
      <h2 className="visually-hidden">Choose how to sign in</h2>
      <ul className={styles.roles} aria-label="Sign in as">
        {ROLES.map(({ role, title, description, icon: Icon, chip }) => (
          <li key={role}>
            <Link to={`/sign-in/${role}`} className={styles.roleLink}>
              <span className={styles.roleIcon} aria-hidden="true">
                <Icon size={24} />
              </span>
              <span className={styles.roleText}>
                <span className={styles.roleTitleRow}>
                  <span className={styles.roleTitle}>{title}</span>
                  {chip && <StatusChip tone="neutral">{chip}</StatusChip>}
                </span>
                <span className={styles.roleDesc}>{description}</span>
              </span>
              <ChevronRight className={styles.chevron} size={20} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>

      <h2 className={styles.sectionLabel}>About this prototype</h2>
      <Notice tone="warning" title="Demo access only">
        Sign-in uses shared demo accounts checked in the browser. It is not secure and must not be used with real
        credentials. All companies, people, vehicles and figures are fictional sample data.
      </Notice>
    </AuthLayout>
  );
}
