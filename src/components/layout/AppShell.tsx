import { Suspense, useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { FlashNotice } from './FlashNotice';
import { SkeletonList } from '../ui/Skeleton';
import type { NavItem } from '@/app/navigation';
import { cx } from '@/lib/cx';
import { DemoBadge } from '../ui';
import { AccountMenu } from './AccountMenu';
import { BrandMark } from './BrandMark';
import styles from './AppShell.module.css';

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

interface AppShellProps {
  navItems: readonly NavItem[];
  homePath: string;
  roleLabel: string;
  /** Desktop side navigation (manager). Without it the bottom bar shows at every width. */
  sideNav?: boolean;
  /** Narrow, single-column content (driver). */
  narrow?: boolean;
  /** Extra top-bar actions, placed before the account menu. */
  actions?: ReactNode;
}

/** Shared application frame for every role. */
export function AppShell({ navItems, homePath, roleLabel, sideNav = false, narrow = false, actions }: AppShellProps) {
  const mainRef = useFocusMainOnNavigate();
  const navStyle = { '--nav-count': navItems.length } as CSSProperties;

  const links = (className: string, withIconWrap: boolean) =>
    navItems.map((item) => (
      <li key={item.id}>
        <NavLink
          to={item.path}
          end={item.path === homePath}
          className={({ isActive }) => cx(className, isActive && styles.active)}
        >
          {withIconWrap ? (
            <span className={styles.bottomIcon} aria-hidden="true">
              <item.icon size={22} />
            </span>
          ) : (
            <item.icon size={20} aria-hidden="true" />
          )}
          {item.label}
        </NavLink>
      </li>
    ));

  return (
    <div className={cx(styles.shell, sideNav && styles.withSideNav, narrow && styles.narrow)}>
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      {sideNav && (
        <div className={styles.sideRail}>
          <nav className={styles.sideNav} aria-label="Main">
            <div className={styles.sideBrand}>
              <BrandMark to={homePath} inverse subtitle={roleLabel} />
            </div>
            <ul className={styles.sideList}>{links(styles.sideLink!, false)}</ul>
            <p className={styles.sideFooter}>Prototype build. All figures are fictional sample data.</p>
          </nav>
        </div>
      )}

      <div className={styles.content}>
        <header className={styles.topBar}>
          <div className={styles.topBarBrand}>
            <BrandMark to={homePath} subtitle={sideNav ? undefined : roleLabel} />
          </div>
          <div className={styles.topBarSpacer} />
          <div className={styles.topActions}>
            <span className={styles.demoPill}>
              <DemoBadge>Demo</DemoBadge>
            </span>
            {actions}
            <AccountMenu />
          </div>
        </header>

        <main id="main" ref={mainRef} tabIndex={-1} className={styles.main}>
          <FlashNotice />
          <Suspense fallback={<SkeletonList rows={4} rowHeight={56} label="Loading" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav className={styles.bottomNav} aria-label="Main" style={navStyle}>
        <ul className={styles.bottomList}>{links(styles.bottomLink!, true)}</ul>
      </nav>
    </div>
  );
}
