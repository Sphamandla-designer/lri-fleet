import { Compass } from 'lucide-react';
import { ButtonLink, Card, EmptyState } from '@/components/ui';
import styles from './NotFoundScreen.module.css';

export function NotFoundScreen({ homePath = '/' }: { homePath?: string }) {
  return (
    <div className={styles.wrap}>
      <Card>
        <EmptyState
          icon={<Compass size={22} />}
          title="Page not found"
          description="The page you’re looking for doesn’t exist or has moved."
          action={<ButtonLink to={homePath}>Go to home</ButtonLink>}
        />
      </Card>
    </div>
  );
}
