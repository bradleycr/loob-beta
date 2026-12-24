import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import HostEventModal, { HOST_EVENTS_STORAGE_KEY } from '../../components/HostEvent';

describe('HostEventModal', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  const shelf = [
    {
      id: 'res_space',
      kind: 'space',
      title: 'Garden studio',
      owner: { id: 'agt_mira', name: 'Mira' },
      tags: ['venue', 'studio'],
      availability: 'available',
    },
    {
      id: 'res_pa',
      kind: 'item',
      title: 'PA sound system',
      owner: { id: 'agt_mira', name: 'Mira' },
      tags: ['speaker'],
      availability: 'available',
    },
  ];

  const postResult = {
    proposals: [
      {
        needId: 'main-hall',
        needName: 'Main hall',
        negotiationId: 'neg_1',
        resourceId: 'res_space',
        resourceTitle: 'Garden studio',
        lenderName: 'Mira',
        status: 'awaiting_confirmation',
        terms: { cost: '€40', pickup: 'Friday evening' },
      },
    ],
    unmatched: [
      { needId: 'catering', needName: 'Catering', reason: 'no_listing' },
      { needId: 'custom-0', needName: 'Cloakroom', reason: 'no_listing' },
    ],
    emailed: true,
  };

  beforeEach(() => {
    window.localStorage.clear();
    fetchMock = jest.fn(async (input: any, init?: any) => {
      const url = String(input);
      if (url.includes('/api/loobrary/resources')) {
        return { ok: true, json: async () => ({ resources: shelf }) } as any;
      }
      if (url.includes('/api/loobrary/host-events') && init?.method === 'POST') {
        return { ok: true, json: async () => postResult } as any;
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('asks what the event needs, shows shelf counts and keeps send disabled until valid', async () => {
    const onClose = jest.fn();
    render(
      <HostEventModal
        open
        onClose={onClose}
        companionName="Logis"
        ownerId="user-1"
        displayName="QA"
      />
    );

    expect(
      screen.getByRole('heading', { name: 'What do you need for your event?' })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(15);

    const send = screen.getByRole('button', { name: /Send Logis to source/i });
    expect(send).toBeDisabled();

    // Name alone is not enough.
    fireEvent.change(screen.getByLabelText('Name your event'), {
      target: { value: 'Courtyard party' },
    });
    expect(send).toBeDisabled();

    // Pick two needs; shelf counts appear from /api/loobrary/resources.
    fireEvent.click(screen.getByRole('button', { name: /Main hall/ }));
    fireEvent.click(screen.getByRole('button', { name: /Speaker stack/ }));
    expect(send).toBeEnabled();
    await waitFor(() => expect(screen.getByText('2 picked')).toBeInTheDocument());
    await waitFor(() => expect(screen.getAllByText(/1 on shelf/).length).toBe(2));

    // Toggle off works.
    fireEvent.click(screen.getByRole('button', { name: /Speaker stack/ }));
    expect(screen.getByText('1 picked')).toBeInTheDocument();
  });

  it('adds custom needs, posts the matched brief and shows batched green-light results', async () => {
    const onClose = jest.fn();
    const onLaunched = jest.fn();
    const events: Array<{ type: string; detail: string }> = [];
    const navListener = (event: Event) =>
      events.push({
        type: 'navigate',
        detail: (event as CustomEvent<string>).detail,
      });
    const openListener = (event: Event) =>
      events.push({
        type: 'open',
        detail: (event as CustomEvent<string>).detail,
      });
    window.addEventListener('loob:navigate', navListener);
    window.addEventListener('loob:open-negotiation', openListener);

    render(
      <HostEventModal
        open
        onClose={onClose}
        companionName="Logis"
        ownerId="user-1"
        displayName="QA Royes"
        companionId="logis"
        onLaunched={onLaunched}
      />
    );

    fireEvent.change(screen.getByLabelText('Name your event'), {
      target: { value: 'Midsummer courtyard party' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Catering/ }));
    fireEvent.click(screen.getByRole('button', { name: /Main hall/ }));

    const addInput = screen.getByLabelText('Add your own need');
    fireEvent.change(addInput, { target: { value: 'Cloakroom' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Cloakroom')).toBeInTheDocument();
    expect(screen.getByText('3 picked')).toBeInTheDocument();

    // Duplicate built-in and duplicate custom are rejected.
    fireEvent.change(addInput, { target: { value: 'catering' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('That need is already in the list above.')).toBeInTheDocument();
    fireEvent.change(addInput, { target: { value: 'cloakroom' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('You already added that one.')).toBeInTheDocument();

    const send = screen.getByRole('button', { name: /Send Logis to source/i });
    await waitFor(() => expect(screen.getAllByText(/1 on shelf/).length).toBeGreaterThanOrEqual(1));
    fireEvent.click(send);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Sourcing started.' })).toBeInTheDocument()
    );

    const postCall = fetchMock.mock.calls.find(([url, init]) =>
      String(url).includes('/host-events') && init?.method === 'POST'
    );
    expect(postCall).toBeTruthy();
    const body = JSON.parse(postCall![1].body);
    expect(body).toMatchObject({
      eventName: 'Midsummer courtyard party',
      ownerId: 'user-1',
      name: 'QA Royes',
      companionId: 'logis',
    });
    expect(body.needs).toEqual([
      { id: 'catering', name: 'Catering', resourceId: null },
      { id: 'main-hall', name: 'Main hall', resourceId: 'res_space' },
      { id: 'custom-0', name: 'Cloakroom', resourceId: null },
    ]);

    // Result screen uses the real proposals and failures.
    expect(screen.getByText('1 proposed deal awaiting your green light')).toBeInTheDocument();
    expect(screen.getByText('Garden studio')).toBeInTheDocument();
    expect(screen.getByText(/€40/)).toBeInTheDocument();
    expect(screen.getByText('Catering')).toBeInTheDocument();
    expect(screen.getByText('Cloakroom')).toBeInTheDocument();
    expect(screen.getByText(/One batched email is on its way/i)).toBeInTheDocument();

    expect(onLaunched).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Midsummer courtyard party',
        needIds: ['catering', 'main-hall'],
        customNeeds: ['Cloakroom'],
        status: 'sourcing',
      })
    );
    const saved = JSON.parse(window.localStorage.getItem(HOST_EVENTS_STORAGE_KEY) || '[]');
    expect(saved[0].name).toBe('Midsummer courtyard party');

    // "Open proposed deals" navigates to the Loobrary and opens the first negotiation.
    fireEvent.click(screen.getByRole('button', { name: /Open proposed deals/i }));
    expect(onClose).toHaveBeenCalled();
    expect(events).toContainEqual({ type: 'navigate', detail: 'Loobrary' });
    await waitFor(
      () => expect(events).toContainEqual({ type: 'open', detail: 'neg_1' }),
      { timeout: 1200 }
    );

    window.removeEventListener('loob:navigate', navListener);
    window.removeEventListener('loob:open-negotiation', openListener);
  });

  it('shows an error and returns to the form when the sourcing request fails', async () => {
    fetchMock.mockImplementation(async (input: any, init?: any) => {
      const url = String(input);
      if (url.includes('/api/loobrary/resources')) {
        return { ok: true, json: async () => ({ resources: [] }) } as any;
      }
      if (url.includes('/api/loobrary/host-events')) {
        return {
          ok: false,
          json: async () => ({ error: { message: 'Sourcing is offline' } }),
        } as any;
      }
      throw new Error('unexpected');
    });

    render(
      <HostEventModal
        open
        onClose={jest.fn()}
        companionName="Logis"
        ownerId="user-1"
        displayName="QA"
      />
    );

    fireEvent.change(screen.getByLabelText('Name your event'), {
      target: { value: 'Courtyard party' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Main hall/ }));
    fireEvent.click(screen.getByRole('button', { name: /Send Logis to source/i }));

    await waitFor(() => expect(screen.getByText('Sourcing is offline')).toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'What do you need for your event?' })).toBeInTheDocument();
  });

  it('can be closed with the close button', async () => {
    const onClose = jest.fn();
    render(<HostEventModal open onClose={onClose} companionName="Logis" />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Close host an event' }));
    });
    expect(onClose).toHaveBeenCalled();
  });
});
