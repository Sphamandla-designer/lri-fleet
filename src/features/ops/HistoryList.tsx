import styles from '../trips/Trip.module.css';

export interface HistoryItem {
  key: string;
  title: string;
  at: string;
  by: string;
  note?: string;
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
          </div>
        </li>
      ))}
    </ol>
  );
}
