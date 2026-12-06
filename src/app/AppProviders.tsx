import { useEffect, useState, type ReactNode } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { fleetApi } from '@/services/api';
import { queryKeys } from '@/services/queries';
import { AuthProvider } from '@/state/AuthProvider';
import { createQueryClient } from '@/state/queryClient';

export function AppProviders({ children, queryClient }: { children: ReactNode; queryClient?: QueryClient }) {
  const [client] = useState(() => queryClient ?? createQueryClient());

  // Changes made elsewhere (another tab today, server push later) refresh every view.
  useEffect(
    () => fleetApi.subscribe?.(() => void client.invalidateQueries({ queryKey: queryKeys.all })),
    [client],
  );
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
