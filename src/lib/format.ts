const LOCALE = 'en-ZA';

const timeFmt = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false });
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
const longDateFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const numberFmt = new Intl.NumberFormat(LOCALE);

export const formatTime = (iso: string | Date) => timeFmt.format(new Date(iso));

/** Clock time for today, otherwise date and time — so "01:04" is never ambiguous. */
export function formatClock(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  return d.toDateString() === now.toDateString() ? timeFmt.format(d) : dateTimeFmt.format(d);
}
const valid = (d: Date) => !Number.isNaN(d.getTime());
/** Draft orders may have no date yet: invalid or empty dates read "Not set". */
export const formatDateTime = (iso: string | Date) => (valid(new Date(iso)) ? dateTimeFmt.format(new Date(iso)) : 'Not set');
export const formatDate = (iso: string | Date) => (valid(new Date(iso)) ? dateFmt.format(new Date(iso)) : 'Not set');
export const formatLongDate = (d: Date) => longDateFmt.format(d);
export const formatNumber = (n: number) => numberFmt.format(n);

/** "just now", "12 min ago", "3 h ago", "yesterday", or a date. Future: "in 40 min". */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const diffMin = Math.round((Date.parse(iso) - now.getTime()) / 60_000);
  const abs = Math.abs(diffMin);
  const future = diffMin > 0;
  if (abs < 1) return 'just now';
  if (abs < 60) return future ? `in ${abs} min` : `${abs} min ago`;
  const hours = Math.round(abs / 60);
  if (hours < 24) return future ? `in ${hours} h` : `${hours} h ago`;
  if (!future && hours < 48) return 'yesterday';
  return formatDateTime(iso);
}

/** Duration until a time, e.g. "1 h 45 min". Negative durations return "overdue". */
export function formatEta(iso: string, now: Date = new Date()): string {
  const mins = Math.round((Date.parse(iso) - now.getTime()) / 60_000);
  if (mins < 0) return 'Overdue';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** "Sipho Ndlovu" → "SN" */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}
