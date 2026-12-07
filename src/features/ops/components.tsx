import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import styles from './Ops.module.css';

export interface Tab<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** Status filter as a row of toggle buttons. */
export function FilterTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string;
  tabs: readonly Tab<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.tabs} role="group" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.value} type="button" className={styles.tab} aria-pressed={t.value === value} onClick={() => onChange(t.value)}>
          {t.label}
          {t.count !== undefined && <span className={styles.tabCount}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** A tappable list row that opens a record. */
export function RecordRow({ to, top, main, meta }: { to: string; top: ReactNode; main?: ReactNode; meta?: ReactNode }) {
  return (
    <Link to={to} className={styles.row}>
      <div>
        <div className={styles.rowTop}>{top}</div>
        {main && <p className={styles.rowMain}>{main}</p>}
        {meta && <p className={styles.rowMeta}>{meta}</p>}
      </div>
      <ChevronRight className={styles.chevron} size={20} aria-hidden="true" />
    </Link>
  );
}

/** Label/value pairs. Pass `undefined` as a value to show it as missing. */
export function Facts({ items }: { items: [label: string, value: ReactNode | undefined, missingText?: string][] }) {
  return (
    <dl className={styles.facts}>
      {items.map(([label, value, missing]) => (
        <div key={label} style={{ display: 'contents' }}>
          <dt>{label}</dt>
          <dd>{value === undefined || value === '' ? <span className={styles.missing}>{missing ?? 'Not provided'}</span> : value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FormSection({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className={styles.section}>
      <legend className={styles.sectionTitle}>{title}</legend>
      {hint && <p className={styles.sectionHint}>{hint}</p>}
      {children}
    </fieldset>
  );
}

export function Figure({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className={styles.figure}>
      <p className={styles.figureValue}>{value}</p>
      <p className={styles.figureLabel}>{label}</p>
    </div>
  );
}
