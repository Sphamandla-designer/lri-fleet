import type { ReactNode } from 'react';
import type { QueryState } from '@/lib/combineQueries';
import { describeError } from '@/services/api/errors';
import { ErrorState } from '../ui';

interface QueryBoundaryProps<T> {
  state: QueryState<T>;
  loading: ReactNode;
  /** Shown when `isEmpty(data)` is true. */
  empty?: ReactNode;
  isEmpty?: (data: T) => boolean;
  errorTitle?: string;
  compact?: boolean;
  children: (data: T) => ReactNode;
}

/**
 * The one place that decides between loading, error, empty and content.
 * Every data-backed section uses it, so the four states stay consistent.
 */
export function QueryBoundary<T>({
  state,
  loading,
  empty,
  isEmpty,
  errorTitle,
  compact = true,
  children,
}: QueryBoundaryProps<T>) {
  if (state.isError && state.data === undefined) {
    return (
      <ErrorState
        title={errorTitle}
        message={describeError(state.error)}
        onRetry={state.refetch}
        retrying={state.isFetching}
        compact={compact}
      />
    );
  }
  if (state.data === undefined) return <>{loading}</>;
  if (empty && isEmpty?.(state.data)) return <>{empty}</>;
  return <>{children(state.data)}</>;
}
