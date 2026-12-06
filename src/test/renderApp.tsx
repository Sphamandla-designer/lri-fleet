import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { AppProviders } from '@/app/AppProviders';
import { AppRoutes } from '@/app/AppRoutes';
import type { UserRole } from '@/domain/types';
import { DEMO_ACCOUNTS } from '@/services/auth/demoAuth';

export function renderApp(route: string, options: { signedInAs?: UserRole } = {}) {
  if (options.signedInAs) {
    sessionStorage.setItem('lri-fleet:demo-session', JSON.stringify(DEMO_ACCOUNTS[options.signedInAs].user));
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  const utils = render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
  return { ...utils, user, queryClient };
}
