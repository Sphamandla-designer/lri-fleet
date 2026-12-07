export type DomainErrorCode = 'not_found' | 'forbidden' | 'not_allowed' | 'invalid' | 'conflict';

/** A rule was broken. The data layer maps the code to an API status. */
export class DomainError extends Error {
  readonly code: DomainErrorCode;
  /** Field-level messages for forms, keyed by field path (e.g. "cargo.quantity"). */
  readonly fieldErrors?: Record<string, string>;

  constructor(code: DomainErrorCode, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}
