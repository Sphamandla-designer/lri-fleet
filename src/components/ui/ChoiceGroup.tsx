import { useId } from 'react';
import { CircleAlert } from 'lucide-react';
import { cx } from '@/lib/cx';
import styles from './ChoiceGroup.module.css';

export interface Choice<T extends string | number> {
  value: T;
  label: string;
}

interface ChoiceGroupProps<T extends string | number> {
  legend: string;
  name: string;
  options: readonly Choice<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  columns?: number;
  variant?: 'tiles' | 'segmented';
  error?: string;
}

/** Single-choice radio group rendered as tiles or a segmented control. */
export function ChoiceGroup<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
  columns = options.length,
  variant = 'tiles',
  error,
}: ChoiceGroupProps<T>) {
  const errorId = useId();
  return (
    <fieldset
      className={cx(styles.fieldset, styles[variant], error && styles.invalid)}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <label key={String(o.value)} className={styles.option}>
            <input
              type="radio"
              name={name}
              value={String(o.value)}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              aria-invalid={error ? true : undefined}
            />
            <span className={styles.face}>{o.label}</span>
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className={styles.error}>
          <CircleAlert size={16} aria-hidden="true" />
          {error}
        </p>
      )}
    </fieldset>
  );
}
