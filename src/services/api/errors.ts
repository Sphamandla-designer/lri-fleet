export class ApiError extends Error {
  readonly status: number;
  readonly retryable: boolean;
  /** Per-field messages keyed by input path, e.g. "collection.place.city". */
  readonly fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    options: { status?: number; retryable?: boolean; fieldErrors?: Record<string, string> } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 500;
    this.retryable = options.retryable ?? true;
    this.fieldErrors = options.fieldErrors;
  }
}

export function describeError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong.';
}

export function fieldErrorsOf(error: unknown): Record<string, string> {
  return error instanceof ApiError && error.fieldErrors ? error.fieldErrors : {};
}
