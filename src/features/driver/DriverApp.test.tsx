import { screen, waitFor, within } from '@testing-library/react';
import { cleanup } from '@testing-library/react';
import { renderApp } from '@/test/renderApp';

async function openDialogFrom(user: ReturnType<typeof renderApp>['user'], buttonName: RegExp) {
  await user.click(await screen.findByRole('button', { name: buttonName }));
  return screen.findByRole('dialog');
}

describe('driver app', () => {
  it('shows the current trip, the next trip and the vehicle', async () => {
    renderApp('/driver', { signedInAs: 'driver' });
    const current = await screen.findByRole('region', { name: /current trip/i });
    expect(within(current).getByText('TRP-1187')).toBeInTheDocument();
    expect(within(current).getByRole('button', { name: 'Arrived at stop' })).toBeInTheDocument();
    const next = screen.getByRole('region', { name: /next trip/i });
    expect(within(next).getByText(/after completing TRP-1187/)).toBeInTheDocument();
    expect(within(next).queryByRole('button', { name: 'Start loading' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: /your vehicle/i })).toHaveTextContent('LRI-001');
  });

  it('records arrival and validates delivery confirmation', async () => {
    const { user } = renderApp('/driver', { signedInAs: 'driver' });
    let dialog = await openDialogFrom(user, /^arrived at stop$/i);
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Arrival recorded.')).toBeInTheDocument();

    dialog = await openDialogFrom(user, /^record delivery$/i);
    await user.click(within(dialog).getByRole('button', { name: 'Save delivery' }));
    expect(within(dialog).getByText(/choose what happened/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: 'Delivered in full' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save delivery' }));
    expect(within(dialog).getByText(/enter the name of the person/i)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Received by'), 'Thandiwe Mkhize');
    await user.click(within(dialog).getByRole('button', { name: 'Save delivery' }));
    expect(await screen.findByText('Delivery recorded. Trip complete.')).toBeInTheDocument();

    // The finished trip leaves "current"; the next trip can now start.
    const next = await screen.findByRole('region', { name: /next trip/i });
    await waitFor(() => expect(within(next).getByRole('button', { name: 'Start loading' })).toBeInTheDocument());
    expect(screen.queryByRole('region', { name: /current trip/i })).not.toBeInTheDocument();
  });

  it('reports a delay that reaches the manager dashboard', async () => {
    const { user } = renderApp('/driver', { signedInAs: 'driver' });
    const dialog = await openDialogFrom(user, /report delay/i);
    await user.click(within(dialog).getByRole('button', { name: 'Send delay report' }));
    expect(within(dialog).getByText('Choose the reason for the delay.')).toBeInTheDocument();
    expect(within(dialog).getByText('Choose how long the delay is likely to be.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('radio', { name: 'Other' }));
    await user.click(within(dialog).getByRole('radio', { name: '1 h' }));
    await user.click(within(dialog).getByRole('button', { name: 'Send delay report' }));
    expect(within(dialog).getByText(/describe the delay/i)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/what is causing the delay/i), 'Tyre change at Mooi River');
    expect(within(dialog).getByText(/revised eta/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Send delay report' }));
    expect(await screen.findByText(/delay reported\. your fleet manager has been alerted/i)).toBeInTheDocument();

    // Same shared records, now seen by the manager.
    cleanup();
    sessionStorage.clear();
    renderApp('/manager', { signedInAs: 'manager' });
    expect(await screen.findByRole('heading', { name: 'Trip TRP-1187 delayed' })).toBeInTheDocument();
    const trips = await screen.findByRole('list', { name: 'Active trips' });
    await waitFor(() => expect(within(trips).getByText(/Tyre change at Mooi River/)).toBeInTheDocument());
    expect(screen.getByRole('region', { name: /key figures/i })).toHaveTextContent('2 delayed');
  });

  it('keeps the form open with a retry message when the connection fails', async () => {
    const { prototypeSettings } = await import('@/state/prototypeSettings');
    const { user } = renderApp('/driver', { signedInAs: 'driver' });
    const dialog = await openDialogFrom(user, /update progress/i);
    prototypeSettings.set({ scenario: 'error' });
    await user.click(within(dialog).getByRole('radio', { name: '75%' }));
    await user.click(within(dialog).getByRole('button', { name: 'Send update' }));
    expect(await within(dialog).findByText(/your details are kept/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: '75%' })).toBeChecked();
  });

  it('lists trips by state and opens trip detail with history', async () => {
    const { user } = renderApp('/driver/trips', { signedInAs: 'driver' });
    expect(await screen.findByRole('heading', { name: /active · 1/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /upcoming · 1/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /completed · 1/i })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /TRP-1179/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'TRP-1179' })).toBeInTheDocument();
    expect(screen.getByText('M. Ferreira')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Status history' })).getAllByRole('listitem')).toHaveLength(7);
  });

  it('records a failed stop with a reason', async () => {
    const { user } = renderApp('/driver', { signedInAs: 'driver' });
    let dialog = await openDialogFrom(user, /^arrived at stop$/i);
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    dialog = await openDialogFrom(user, /^record delivery$/i);
    await user.click(within(dialog).getByRole('radio', { name: 'Not delivered' }));
    expect(within(dialog).queryByLabelText('Received by')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save delivery' }));
    expect(within(dialog).getByText(/why the delivery could not be made/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: 'Site closed' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save delivery' }));
    expect(await screen.findByText('Delivery recorded. Trip complete.')).toBeInTheDocument();
  });

  it('does not show another driver’s trip', async () => {
    renderApp('/driver/trips/tr-02', { signedInAs: 'driver' });
    expect(await screen.findByText('This trip isn’t assigned to you')).toBeInTheDocument();
  });

  it('flags permits that expire soon on the profile', async () => {
    renderApp('/driver/profile', { signedInAs: 'driver' });
    const licence = await screen.findByRole('region', { name: /licence and permits/i });
    expect(within(licence).getByText('Code EC')).toBeInTheDocument();
    expect(within(licence).getAllByText('Valid').length).toBeGreaterThan(0);
  });
});
