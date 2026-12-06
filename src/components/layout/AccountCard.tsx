import { LogOut } from 'lucide-react';
import { useSignOut } from '@/features/auth/useSignOut';
import { useSessionUser } from '@/state/useAuth';
import { Avatar, Button, Card, CardHeader } from '../ui';
import styles from './AccountCard.module.css';

const ROLE_LABEL = { manager: 'Fleet Manager', driver: 'Driver' } as const;

export function AccountCard() {
  const user = useSessionUser();
  const signOut = useSignOut();
  return (
    <Card as="section" aria-labelledby="account-heading">
      <CardHeader title="Account" titleId="account-heading" />
      <div className={styles.account}>
        <Avatar name={user.displayName} size={44} />
        <div className={styles.text}>
          <p className={styles.name}>{user.displayName}</p>
          <p className={styles.meta}>{ROLE_LABEL[user.role]} · Demo session (not secured)</p>
        </div>
        <Button variant="danger" icon={<LogOut size={18} aria-hidden="true" />} onClick={signOut}>
          Sign out
        </Button>
      </div>
    </Card>
  );
}
