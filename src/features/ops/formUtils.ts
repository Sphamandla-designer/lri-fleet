/** Helpers shared by the operations forms. */

/** ISO → value for <input type="datetime-local"> in the browser's time zone. */
export function toLocalInput(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local value → ISO (empty stays empty so validation can flag it). */
export function fromLocalInput(value: string): string {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

/** Text → number, or undefined when blank. Invalid text becomes NaN so validation catches it. */
export function parseOptionalNumber(value: string): number | undefined {
  const t = value.trim().replace(/\s/g, '').replace(',', '.');
  return t === '' ? undefined : Number(t);
}

export const parseInteger = (value: string): number => {
  const t = value.trim();
  return t === '' ? NaN : Number(t);
};

/** A fresh idempotency key for one create attempt. */
export const newIdempotencyKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random()}`;

/** Moves focus to the first invalid field after a failed submit. */
export function focusFirstError(form: HTMLFormElement | null) {
  requestAnimationFrame(() => {
    form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}

/** Keeps only errors whose key starts with one of the prefixes. */
export const pickErrors = (errors: Record<string, string>, prefix: string) =>
  Object.fromEntries(Object.entries(errors).filter(([k]) => k === prefix || k.startsWith(`${prefix}.`)));

/** Case-insensitive match of a query against any of the given texts. */
export function matches(query: string, ...texts: (string | undefined)[]) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return texts.some((t) => t?.toLowerCase().includes(q));
}
