import type { FieldChange } from '@/domain/types';
import styles from '../trips/Trip.module.css';
import ops from './Ops.module.css';

export interface HistoryItem {
  key: string;
  title: string;
  at: string;
  by: string;
  note?: string;
  /** Previous → new values, kept for the audit trail. */
  changes?: FieldChange[];
}

/** Vertical timeline of status changes (newest last). */
export function HistoryList({ items, label }: { items: HistoryItem[]; label: string }) {
  const fmt = new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  return (
    <ol className={styles.timeline} aria-label={label}>
      {items.map((h) => (
        <li key={h.key} className={styles.event}>
          <span className={styles.eventDot} aria-hidden="true" />
          <div>
            <p className={styles.eventTitle}>{h.title}</p>
            <p className={styles.eventMeta}>
              {fmt.format(new Date(h.at))} · {h.by}
            </p>
            {h.note && <p className={styles.eventNote}>{h.note}</p>}
            {h.changes && h.changes.length > 0 && <ChangeList changes={h.changes} />}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** "Label: previous → new" rows. */
export function ChangeList({ changes }: { changes: FieldChange[] }) {
  return (
    <ul className={ops.changes} aria-label="Changes">
      {changes.map((c) => (
        <li key={c.field}>
          <span className={ops.changeLabel}>{c.label}</span>
          <span>
            <del className={ops.changeFrom}>{c.from}</del>
            <span aria-hidden="true"> → </span>
            <span className={ops.visuallyHidden}> changed to </span>
            <ins className={ops.changeTo}>{c.to}</ins>
          </span>
        </li>
      ))}
    </ul>
  );
}
