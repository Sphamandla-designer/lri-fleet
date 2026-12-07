/** Small validators shared by domain rules and forms. */

export type FieldErrors = Record<string, string>;

export const isBlank = (v: string | undefined | null) => !v || !v.trim();

const PHONE_RE = /^\+?[\d\s()-]{9,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkRequired(errors: FieldErrors, path: string, value: string | undefined, message: string) {
  if (isBlank(value)) errors[path] = message;
}

export function checkPhone(errors: FieldErrors, path: string, value: string | undefined, required = true) {
  if (isBlank(value)) {
    if (required) errors[path] = 'Enter a phone number.';
    return;
  }
  const digits = value!.replace(/\D/g, '');
  if (!PHONE_RE.test(value!.trim()) || digits.length < 9) errors[path] = 'Enter a valid phone number, e.g. 031 555 0141.';
}

export function checkEmail(errors: FieldErrors, path: string, value: string | undefined, required = false) {
  if (isBlank(value)) {
    if (required) errors[path] = 'Enter an email address.';
    return;
  }
  if (!EMAIL_RE.test(value!.trim())) errors[path] = 'Enter a valid email address.';
}

export function checkMaxLength(errors: FieldErrors, path: string, value: string | undefined, max: number) {
  if ((value?.trim().length ?? 0) > max) errors[path] = `Keep this under ${max} characters.`;
}

/** Positive number check for optional numeric fields. */
export function checkOptionalPositive(errors: FieldErrors, path: string, value: number | undefined, label: string) {
  if (value === undefined) return;
  if (!Number.isFinite(value) || value <= 0) errors[path] = `${label} must be more than zero.`;
}

export const trimOrUndefined = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);
