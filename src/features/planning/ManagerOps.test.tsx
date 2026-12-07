import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { renderApp } from '@/test/renderApp';

describe('manager operations', () => {
  it('dispatches a planned trip through the stepper, and the driver then sees it', async () => {
    const { user } = renderApp('/manager/trips/tr-12/dispatch', { signedInAs: 'manager' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Dispatch TRP-1195' })).toBeInTheDocument();

    // Unavailable vehicles are listed but can't be chosen.
    const vehicles = screen.getByRole('radiogroup', { name: 'Vehicles' });
    expect(within(vehicles).getByRole('radio', { name: /LRI-015/ })).toBeDisabled();
    expect(within(vehicles).getByRole('radio', { name: /LRI-008/ })).toBeDisabled(); // committed to TRP-1193
    await user.click(screen.getByRole('button', { name: 'Next: driver' }));
    expect(screen.getByText('Choose an available vehicle.')).toBeInTheDocument();

    await user.click(within(vehicles).getByRole('radio', { name: /LRI-014/ }));
    await user.click(screen.getByRole('button', { name: 'Next: driver' }));
    const drivers = await screen.findByRole('radiogroup', { name: 'Drivers' });
    expect(within(drivers).getByRole('radio', { name: /Xolani Majola/ })).toBeDisabled(); // on leave
    expect(within(drivers).getByRole('radio', { name: /Priya Pillay/ })).toBeDisabled(); // code B on a rigid truck
    await user.click(within(drivers).getByRole('radio', { name: /Johannes Botha/ }));
    await user.click(screen.getByRole('button', { name: 'Next: review' }));

    // LRI-014 has no recorded payload → a warning that must be acknowledged, not a guess.
    expect(await screen.findByText(/check before dispatching/i)).toBeInTheDocument();
    expect(screen.getByText(/payload capacity is not recorded/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm dispatch' }));
    expect(screen.getByText(/confirm you have reviewed the warnings/i)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /reviewed these warnings/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm dispatch' }));

    expect(await screen.findByText(/TRP-1195 dispatched to Johannes Botha/)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'TRP-1195' })).toBeInTheDocument();
    expect(screen.getByText(/waiting for johannes to accept/i)).toBeInTheDocument();

    // The same record in the driver app.
    cleanup();
    sessionStorage.clear();
    sessionStorage.setItem(
      'lri-fleet:demo-session',
      JSON.stringify({ id: 'u-x', displayName: 'Johannes Botha', role: 'driver', driverId: 'dr-11', authMode: 'demo' }),
    );
    const driver = renderApp('/driver');
    const next = await screen.findByRole('region', { name: /next trip/i });
    expect(within(next).getByText('TRP-1195')).toBeInTheDocument();
    await driver.user.click(within(next).getByRole('button', { name: 'Accept trip' }));
    await driver.user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Accept trip' }));
    expect(await screen.findByText(/trip accepted/i)).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByRole('region', { name: /next trip/i })).getByRole('button', { name: 'Start loading' })).toBeInTheDocument());
  });

  it('validates the order form and keeps required fields clear', async () => {
    const { user } = renderApp('/manager/orders/new?clientId=cl-03', { signedInAs: 'manager' });
    const form = await screen.findByRole('form', { name: 'New transport order' });
    await user.click(within(form).getByRole('button', { name: 'Confirm order' }));
    expect(await within(form).findByText(/fields need attention/i)).toBeInTheDocument();
    expect(within(form).getByText('Describe the cargo.')).toBeInTheDocument();
    expect(within(form).getByText('Choose the collection date and time.')).toBeInTheDocument();
    // The first invalid field gets focus.
    await waitFor(() => expect(document.activeElement).toHaveAttribute('aria-invalid', 'true'));
    expect(within(form).getByLabelText('Client *')).toHaveValue('cl-03');
  });

  it('creates a client and lists it in the directory', async () => {
    const { user } = renderApp('/manager/more/clients/new', { signedInAs: 'manager' });
    const form = await screen.findByRole('form', { name: 'New client' });
    await user.type(within(form).getByLabelText('Trading name *'), 'Isipingo Tiles');
    await user.type(within(form).getByLabelText(/site name/i), 'Showroom');
    await user.type(within(form).getByLabelText('Street address *'), '1 Main Road');
    await user.type(within(form).getByLabelText('Town or city *'), 'Durban');
    await user.selectOptions(within(form).getByLabelText('Province *'), 'KwaZulu-Natal');
    await user.type(within(form).getByLabelText('Name *'), 'Zodwa Hlongwane');
    await user.type(within(form).getByLabelText('Phone *'), '031 555 0400');
    await user.click(within(form).getByRole('button', { name: 'Add client' }));
    expect(await screen.findByText('Isipingo Tiles added.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Isipingo Tiles' })).toBeInTheDocument();
  });

  it('approves a client request without planning anything automatically', async () => {
    const { user } = renderApp('/manager/orders/or-08', { signedInAs: 'manager' });
    expect(await screen.findByText(/client request awaiting review/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Approve request' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Approve request' }));
    expect(await screen.findByText(/request TO-24094 approved/i)).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Plan trip' }).length).toBeGreaterThan(0));
    expect(within(screen.getByRole('region', { name: /trips and deliveries/i })).getByText('No trips yet')).toBeInTheDocument();
  });
});
