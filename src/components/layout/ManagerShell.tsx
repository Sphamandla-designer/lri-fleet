import { Bell } from 'lucide-react';
import { MANAGER_BASE, managerPrimaryNav } from '@/app/navigation';
import { openAlerts } from '@/domain/selectors';
import { useAlerts } from '@/services/queries';
import { IconLink } from '../ui';
import { AppShell } from './AppShell';

export function ManagerShell() {
  const alerts = useAlerts();
  const openCount = alerts.data ? openAlerts(alerts.data).length : 0;
  return (
    <AppShell
      navItems={managerPrimaryNav}
      homePath={MANAGER_BASE}
      roleLabel="Fleet Manager"
      sideNav
      actions={
        <IconLink
          to={`${MANAGER_BASE}/more/notifications`}
          label="Notifications"
          icon={<Bell size={22} aria-hidden="true" />}
          badgeCount={openCount}
        />
      }
    />
  );
}
