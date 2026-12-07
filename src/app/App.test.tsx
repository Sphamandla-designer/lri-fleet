import { screen, waitFor, within } from '@testing-library/react';
import { prototypeSettings } from '@/state/prototypeSettings';
import { renderApp } from '@/test/renderApp';

describe('entry and demo authentication', () => {
  it('sends signed-out visitors to role selection', async () => {
    renderApp('/');
    expect(await screen.findByRole('link', { name: /fleet manager/i })).toBeInTheDocument();
    expect(screen.getByText(/demo access only/i)).toBeInTheDocument();
  });

  it('validates the sign-in form before submitting', async () => {
    const { user } = renderApp('/sign-in/manager');
    await user.click(await screen.findByRole('button', { name: /^sign in$/i }));
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('rejects wrong credentials with an explanation', async () => {
    const { user } = renderApp('/sign-in/manager');
    await user.type(await screen.findByLabelText('Email'), 'someone@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrongpass');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/don’t match the demo account/i);
  });

  it('signs a manager in with the demo account and opens the dashboard', async () => {
    const { user } = renderApp('/sign-in/manager');
    await user.click(await screen.findByRole('button', { name: /fill in demo details/i }));
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByRole('heading', { name: /operational alerts/i }, { timeout: 3000 })).toBeInTheDocument();
  });

  it('keeps a driver out of the manager app', async () => {
    renderApp('/manager', { signedInAs: 'driver' });
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Today' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Orders' })).not.toBeInTheDocument();
  });

  it('keeps a manager out of the driver app', async () => {
    renderApp('/driver/trips', { signedInAs: 'manager' });
    expect(await screen.findByRole('region', { name: /key figures/i })).toBeInTheDocument();
  });

  it('signs out from the account menu', async () => {
    const { user } = renderApp('/manager', { signedInAs: 'manager' });
    await user.click(await screen.findByRole('button', { name: /account/i }));
    await user.click(screen.getByRole('menuitem', { name: /sign out/i }));
    expect(await screen.findByRole('link', { name: /fleet manager/i })).toBeInTheDocument();
    expect(sessionStorage.getItem('lri-fleet:demo-session')).toBeNull();
  });
});

describe('manager dashboard', () => {
  it('renders headline figures from sample data', async () => {
    renderApp('/manager', { signedInAs: 'manager' });
    const kpis = await screen.findByRole('region', { name: /key figures/i });
    await waitFor(() => expect(within(kpis).getByText('18')).toBeInTheDocument());
    expect(within(kpis).getByText('1 delayed')).toBeInTheDocument();
    expect(within(kpis).getByText('2 urgent')).toBeInTheDocument();
    expect(screen.getAllByText(/fictional demo data/i).length).toBeGreaterThan(0);
  });

  it('lists active trips with delayed trips first', async () => {
    renderApp('/manager', { signedInAs: 'manager' });
    const list = await screen.findByRole('list', { name: 'Active trips' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(6);
    expect(items[0]).toHaveTextContent('TRP-1188');
    expect(items[0]).toHaveTextContent('Delayed');
  });

  it('acknowledges an alert and records it in recent activity', async () => {
    const { user } = renderApp('/manager', { signedInAs: 'manager' });
    const first = await screen.findByRole('button', { name: /acknowledge: trip trp-1188 running late/i });
    await user.click(first);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /acknowledge: trip trp-1188/i })).not.toBeInTheDocument(),
    );
    expect(await screen.findByText(/alert acknowledged: trip trp-1188/i)).toBeInTheDocument();
  });

  it('shows empty states when there is no data', async () => {
    prototypeSettings.set({ scenario: 'empty' });
    renderApp('/manager', { signedInAs: 'manager' });
    expect(await screen.findByText('No active trips')).toBeInTheDocument();
    expect(screen.getByText('No open alerts')).toBeInTheDocument();
    expect(screen.getByText('No vehicles registered')).toBeInTheDocument();
    expect(screen.getByText('No recent activity')).toBeInTheDocument();
  });

  it('shows retryable errors when the data service fails', async () => {
    prototypeSettings.set({ scenario: 'error' });
    const { user } = renderApp('/manager', { signedInAs: 'manager' });
    expect(await screen.findByText('Couldn’t load key figures')).toBeInTheDocument();
    prototypeSettings.set({ scenario: 'normal' });
    await user.click(screen.getAllByRole('button', { name: /try again/i })[0]!);
    expect(await screen.findByRole('region', { name: /key figures/i })).toHaveTextContent('18');
  });
});

describe('manager navigation', () => {
  it('reaches every primary section and marks planned ones clearly', async () => {
    const { user } = renderApp('/manager', { signedInAs: 'manager' });
    const navs = await screen.findAllByRole('navigation', { name: 'Main' });
    const bottom = navs[navs.length - 1]!;
    for (const label of ['Orders', 'Trips', 'Tracking', 'Fleet']) {
      await user.click(within(bottom).getByRole('link', { name: label }));
      expect(await screen.findByRole('heading', { level: 1, name: label })).toBeInTheDocument();
      if (label === 'Tracking') expect(screen.getByText(/planned — not yet built/i)).toBeInTheDocument();
      else expect(screen.queryByText(/planned — not yet built/i)).not.toBeInTheDocument();
      expect(within(bottom).getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
    }
    await user.click(within(bottom).getByRole('link', { name: 'More' }));
    const more = await screen.findByRole('navigation', { name: 'More sections' });
    for (const label of ['Drivers', 'Clients', 'Compliance rules', 'Audit log', 'Deliveries', 'Reports', 'Notifications', 'Settings']) {
      expect(within(more).getByRole('link', { name: new RegExp(`^${label}`) })).toBeInTheDocument();
    }
  });

  it('states that GPS tracking is not connected', async () => {
    renderApp('/manager/tracking', { signedInAs: 'manager' });
    expect(await screen.findByText(/gps tracking: not connected/i)).toBeInTheDocument();
  });

  it('shows a not-found screen for unknown manager routes', async () => {
    renderApp('/manager/nowhere', { signedInAs: 'manager' });
    expect(await screen.findByText('Page not found')).toBeInTheDocument();
  });
});
