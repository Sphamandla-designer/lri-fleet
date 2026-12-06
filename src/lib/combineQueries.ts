import type { UseQueryResult } from '@tanstack/react-query';

type DataOf<Q> = Q extends UseQueryResult<infer D, unknown> ? D : never;

export interface QueryState<T> {
  data: T | undefined;
  error: unknown;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  dataUpdatedAt: number;
  refetch: () => void;
}

/** Merges several queries into one state: pending until all resolve, errored if any fail. */
export function combineQueries<const Q extends readonly UseQueryResult<unknown, unknown>[]>(
  queries: Q,
): QueryState<{ [K in keyof Q]: DataOf<Q[K]> }> {
  const failed = queries.find((q) => q.isError);
  const allReady = queries.every((q) => q.data !== undefined);
  return {
    data: allReady ? (queries.map((q) => q.data) as { [K in keyof Q]: DataOf<Q[K]> }) : undefined,
    error: failed?.error ?? null,
    isPending: !allReady && !failed,
    isError: Boolean(failed),
    isFetching: queries.some((q) => q.isFetching),
    dataUpdatedAt: Math.min(...queries.map((q) => q.dataUpdatedAt || Infinity)),
    refetch: () => {
      queries.forEach((q) => {
        if (q.isError || q.data !== undefined) void q.refetch();
      });
    },
  };
}

export function fromQuery<T>(q: UseQueryResult<T, unknown>): QueryState<T> {
  return {
    data: q.data,
    error: q.error,
    isPending: q.isPending,
    isError: q.isError,
    isFetching: q.isFetching,
    dataUpdatedAt: q.dataUpdatedAt,
    refetch: () => void q.refetch(),
  };
}
