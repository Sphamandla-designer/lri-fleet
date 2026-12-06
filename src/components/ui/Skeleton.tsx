import type { CSSProperties } from 'react';
import styles from './Skeleton.module.css';

interface SkeletonProps {
  width?: CSSProperties['width'];
  height?: CSSProperties['height'];
  radius?: CSSProperties['borderRadius'];
}

export function Skeleton({ width = '100%', height = 16, radius }: SkeletonProps) {
  return <span className={styles.skeleton} style={{ width, height, borderRadius: radius }} aria-hidden="true" />;
}

/** Placeholder rows shown while a section loads. Announces loading to screen readers. */
export function SkeletonList({ rows = 3, rowHeight = 56, label = 'Loading' }: { rows?: number; rowHeight?: number; label?: string }) {
  return (
    <div className={styles.stack} role="status" aria-live="polite">
      <span className="visually-hidden">{label}…</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={rowHeight} radius="var(--radius-md)" />
      ))}
    </div>
  );
}
