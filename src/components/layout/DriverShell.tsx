import { DRIVER_BASE, driverNav } from '@/app/navigation';
import { AppShell } from './AppShell';

export function DriverShell() {
  return <AppShell navItems={driverNav} homePath={DRIVER_BASE} roleLabel="Driver" narrow />;
}
