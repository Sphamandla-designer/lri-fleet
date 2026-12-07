import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { IconButton, Notice } from '@/components/ui';
import { flash, useFlash } from '@/state/flash';
import styles from './AppShell.module.css';

/**
 * Shows the latest flash message. It survives the navigation that usually
 * follows the action, and clears on the next one after that.
 */
export function FlashNotice() {
  const message = useFlash();
  const { pathname } = useLocation();
  const shownAt = useRef<{ id: number; path: string; at: number } | null>(null);

  useEffect(() => {
    if (!message) return;
    const seen = shownAt.current;
    if (seen?.id !== message.id) shownAt.current = { id: message.id, path: pathname, at: Date.now() };
    else if (seen.path !== pathname) {
      // Navigation right after the action is part of it; later ones clear the message.
      if (Date.now() - seen.at < 1500) shownAt.current = { ...seen, path: pathname };
      else flash.clear();
    }
  }, [message, pathname]);

  if (!message) return null;
  return (
    <div className={styles.flash}>
      <Notice tone={message.tone} role="status">
        <span className={styles.flashRow}>
          <span>{message.message}</span>
          <IconButton label="Dismiss message" icon={<X size={18} aria-hidden="true" />} onClick={() => flash.clear()} />
        </span>
      </Notice>
    </div>
  );
}
