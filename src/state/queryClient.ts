import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/services/api/errors';

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (count, error) => !(error instanceof ApiError && !error.retryable) && count < 1,
      },
    },
  });
}
