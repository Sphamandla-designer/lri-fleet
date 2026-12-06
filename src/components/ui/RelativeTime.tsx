import { formatDateTime, formatRelative } from '@/lib/format';

/** Relative time with the absolute time available on hover and to assistive tech. */
export function RelativeTime({ iso, now }: { iso: string; now?: Date }) {
  return (
    <time dateTime={iso} title={formatDateTime(iso)}>
      {formatRelative(iso, now)}
    </time>
  );
}
