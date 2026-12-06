import { useEffect, useRef } from 'react';
import { Bell } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { MANAGER_BASE, managerPrimaryNav } from '@/app/navigation';
import { openAlerts } from '@/domain/selectors';
import { cx } from '@/lib/cx';
import { useAlerts } from '@/services/queries';
import { DemoBadge, IconLink } from '../ui';
import { AccountMenu } from './AccountMenu';
import { BrandMark } from './BrandMark';
import styles from './ManagerShell.module.css';

function useFocusMainOnNavigate() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const previous = useRef(pathname);
  useEffect(() => {
    // Only on real navigation (not initial mount, which StrictMode may repeat).
    if (previous.current === pathname) return;
    previous.current = pathname;
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);
  return mainRef;
}

export function ManagerShell() {
  const alerts = useAlerts();
  const openCount = alerts.data ? openAlerts(alerts.data).length : 0;
  const mainRef = useFocusMainOnNavigate();

  return (
    <div className={styles.shell}>
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <div className={styles.sideRail}>
        <nav className={styles.sideNav} aria-label="Main">
          <div className={styles.sideBrand}>
            <BrandMark to={MANAGER_BASE} inverse subtitle="Fleet Manager" />
          </div>
          <ul className={styles.sideList}>
            {managerPrimaryNav.map((item) => (
              <li key={item.id}>
                <NavLink
                  to={item.path}
                  end={item.path === MANAGER_BASE}
                  className={({ isActive }) => cx(styles.sideLink, isActive && styles.active)}
                >
                  <item.icon size={20} aria-hidden="true" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
          <p className={styles.sideFooter}>
            Prototype build. All figures are fictional sample data.
          </p>
        </nav>
      </div>

      <div className={styles.content}>
        <header className={styles.topBar}>
          <div className={styles.topBarBrand}>
            <BrandMark to={MANAGER_BASE} />
          </div>
          <div className={styles.topBarSpacer} />
          <div className={styles.topActions}>
            <span className={styles.demoPill}>
              <DemoBadge>Demo</DemoBadge>
            </span>
            <IconLink
              to={`${MANAGER_BASE}/more/notifications`}
              label="Notifications"
              icon={<Bell size={22} aria-hidden="true" />}
              badgeCount={openCount}
            />
            <AccountMenu />
          </div>
        </header>

        <main id="main" ref={mainRef} tabIndex={-1} className={styles.main}>
          <Outlet />
        </main>
      </div>

      <nav className={styles.bottomNav} aria-label="Main">
        <ul className={styles.bottomList}>
          {managerPrimaryNav.map((item) => (
            <li key={item.id}>
              <NavLink
                to={item.path}
                end={item.path === MANAGER_BASE}
                className={({ isActive }) => cx(styles.bottomLink, isActive && styles.active)}
              >
                <span className={styles.bottomIcon} aria-hidden="true">
                  <item.icon size={22} />
                </span>
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
