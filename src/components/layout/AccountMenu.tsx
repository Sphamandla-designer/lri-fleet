import { useEffect, useId, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { useSignOut } from '@/features/auth/useSignOut';
import { useSessionUser } from '@/state/useAuth';
import { Avatar } from '../ui';
import styles from './AccountMenu.module.css';

const ROLE_LABEL = { manager: 'Fleet Manager', driver: 'Driver' } as const;

export function AccountMenu() {
  const user = useSessionUser();
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    firstItemRef.current?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account: ${user.displayName}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Avatar name={user.displayName} size={36} />
      </button>
      {open && (
        <div className={styles.menu} id={menuId} role="menu" aria-label="Account">
          <div className={styles.identity} role="none">
            <p className={styles.name}>{user.displayName}</p>
            <p className={styles.meta}>{ROLE_LABEL[user.role]} · Demo session</p>
          </div>
          <button
            ref={firstItemRef}
            type="button"
            role="menuitem"
            className={styles.item}
            onClick={signOut}
          >
            <LogOut size={18} aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
