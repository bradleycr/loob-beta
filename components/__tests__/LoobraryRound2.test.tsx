import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LoobraryView } from '../LoobraryView';
import { renderWithProviders } from '../../test/setup';

const OWNER = 'owner-qa';
const ME = { id: 'agt_me', kind: 'loob', ownerId: OWNER, name: 'Lena' };
const OTHER = { id: 'agt_other', kind: 'loob', ownerId: 'owner-other', name: 'Omar' };
const TRUST = {
  xp: 30,
  level: { level: 1, title: 'Newcomer', progress: 0.5, xpToNext: 20, nextTitle: 'Trusted' },
  totals: { loansGiven: 1, loansTaken: 0, completedLoans: 1, distinctCounterparties: 1, vouchesReceived: 0 },
};

const json = (data: any, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => data } as any);

const BASE_LOAN = {
  id: 'loan_pending',
  resourceId: 'res_1',
  resourceTitle: 'Field Trowel',
  resourceKind: 'item',
  lenderAgentId: OTHER.id,
  borrowerAgentId: ME.id,
  status: 'requested',
  createdAt: '2026-12-24T10:00:00.000Z',
  updatedAt: '2026-12-24T10:05:00.000Z',
};

function makeFetch(opts: {
  loans?: any[];
  negotiations?: any[];
  loobricates?: any[];
  onCall?: (url: string, method: string, body: any) => any;
}) {
  const calls: { url: string; method: string; body: any }[] = [];
  const fetchMock = jest.fn((input: any, init?: any) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method, body });
    const custom = opts.onCall?.(url, method, body);
    if (custom) return custom;
    if (url === '/api/auth/session') return json({});
    if (url.startsWith('/api/loobrary/resources')) return json({ resources: [] });
    if (url === '/api/loobrary/agents') return json({ agents: [ME, OTHER] });
    if (url === `/api/loobrary/agents/${ME.id}`) return json({ agent: ME, trust: TRUST });
    if (url === '/api/loobrary/loobricates') return json({ loobricates: opts.loobricates || [] });
    if (url.startsWith('/api/loobrary/loans?')) return json({ loans: opts.loans || [], vouchedLoanIds: [] });
    if (url.startsWith('/api/loobrary/negotiations')) return json({ negotiations: opts.negotiations || [] });
    return json({ error: `unexpected ${method} ${url}` }, 500);
  });
  return { fetchMock, calls };
}

const signedIn = { userId: OWNER, isAnonymous: false, pseudonym: 'Lena', connectedLoobricates: [] };

describe('Loobrary round 2: loan card and place cards', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('loobrary_owner_id', OWNER);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('loan card says you confirmed and who it waits for', async () => {
    const { fetchMock } = makeFetch({
      loans: [BASE_LOAN],
      negotiations: [
        {
          id: 'neg_1',
          loanId: BASE_LOAN.id,
          status: 'awaiting_confirmation',
          borrowerAgentId: ME.id,
          lenderAgentId: OTHER.id,
          borrowerConfirmed: true,
          lenderConfirmed: false,
        },
      ],
    });
    (global as any).fetch = fetchMock;

    renderWithProviders(<LoobraryView />, signedIn);

    fireEvent.click(await screen.findByText(/Loans/));
    await waitFor(() => {
      const sub = document.querySelector('.loobrary-loan-sub');
      expect(sub?.textContent).toContain('You confirmed');
      expect(sub?.textContent).toContain('waiting for Omar');
    });
    // The flat old label no longer hides the confirmation state.
    expect(document.querySelector('.loobrary-loan-sub')?.textContent).not.toContain('· Requested');
  });

  it('loan card says who has confirmed when it is waiting for you', async () => {
    const loan = { ...BASE_LOAN, borrowerAgentId: OTHER.id, lenderAgentId: ME.id };
    const { fetchMock } = makeFetch({
      loans: [loan],
      negotiations: [
        {
          id: 'neg_2',
          loanId: loan.id,
          status: 'awaiting_confirmation',
          borrowerAgentId: OTHER.id,
          lenderAgentId: ME.id,
          borrowerConfirmed: true,
          lenderConfirmed: false,
        },
      ],
    });
    (global as any).fetch = fetchMock;

    renderWithProviders(<LoobraryView />, signedIn);

    fireEvent.click(await screen.findByText(/Loans/));
    await waitFor(() => {
      const sub = document.querySelector('.loobrary-loan-sub');
      expect(sub?.textContent).toContain('Omar confirmed');
      expect(sub?.textContent).toContain('waiting for you');
    });
  });

  const PLACE = {
    id: 'loob-2',
    communityId: 'com_koma',
    name: 'Koma Back Room',
    description: 'A back room with a long table.',
    joinPolicy: 'open',
    memberCount: 3,
    viewerIsMember: false,
  };

  it('space card joins, then says You are in and offers Leave', async () => {
    let joined = false;
    const { fetchMock, calls } = makeFetch({
      loans: [],
      loobricates: [PLACE],
      onCall: (url, method) => {
        if (url === '/api/loobrary/loobricates/com_koma/join' && method === 'POST') {
          joined = true;
          return json({ loobricate: { ...PLACE, viewerIsMember: true, memberCount: 4 }, community: { id: 'com_koma' } });
        }
        if (url === '/api/loobrary/loobricates') {
          return json({ loobricates: [joined ? { ...PLACE, viewerIsMember: true, memberCount: 4 } : PLACE] });
        }
        return null;
      },
    });
    (global as any).fetch = fetchMock;

    renderWithProviders(<LoobraryView />, signedIn);

    // Spaces is the second tab, right after Browse.
    const tabs = Array.from(document.querySelectorAll('.loobrary-tab')).map((t) =>
      (t.textContent || '').trim()
    );
    expect(tabs[0]).toMatch(/^Browse/);
    expect(tabs[1]).toMatch(/^Spaces/);

    fireEvent.click(await screen.findByRole('button', { name: /^Spaces/ }));
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Koma Back Room' })).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    await waitFor(() => {
      expect(screen.getByText(/You.re in/)).toBeInTheDocument();
    });
    expect(calls.some((c) => c.method === 'POST' && c.url === '/api/loobrary/loobricates/com_koma/join')).toBe(true);
    // Someone who is in can leave again.
    expect(screen.getByRole('button', { name: 'Leave' })).toBeInTheDocument();
  });

  it('space card says You are in for a member and Leave sends a remove', async () => {
    let left = false;
    const { fetchMock, calls } = makeFetch({
      loans: [],
      loobricates: [{ ...PLACE, viewerIsMember: true, memberCount: 4 }],
      onCall: (url, method, body) => {
        if (url === '/api/loobricates/loob-2/members' && method === 'PUT') {
          if (body?.action === 'remove') left = true;
          return json({ members: [], admins: [] });
        }
        if (url === '/api/loobrary/loobricates') {
          return json({
            loobricates: [
              left ? { ...PLACE, viewerIsMember: false, memberCount: 3 } : { ...PLACE, viewerIsMember: true, memberCount: 4 },
            ],
          });
        }
        return null;
      },
    });
    (global as any).fetch = fetchMock;

    renderWithProviders(<LoobraryView />, signedIn);

    fireEvent.click(await screen.findByRole('button', { name: /^Spaces/ }));
    await waitFor(() => expect(screen.getByText(/You.re in/)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
    await waitFor(() => {
      const put = calls.find((c) => c.method === 'PUT' && c.url === '/api/loobricates/loob-2/members');
      expect(put?.body).toEqual({ userId: OWNER, action: 'remove' });
    });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Join' })).toBeInTheDocument());
    expect(screen.queryByText(/You.re in/)).toBeNull();
  });

  it('lists a space as a card that opens /place/ID, with type, place and one-line description', async () => {
    const SPACE = {
      ...PLACE,
      type: 'venue',
      city: 'Berlin',
      address: 'Kottbusser Damm 1, 10967 Berlin',
      latitude: 52.495,
      longitude: 13.424,
    };
    const { fetchMock } = makeFetch({ loans: [], loobricates: [SPACE] });
    (global as any).fetch = fetchMock;

    renderWithProviders(<LoobraryView />, signedIn);
    fireEvent.click(await screen.findByRole('button', { name: /^Spaces/ }));

    const link = await screen.findByRole('link', { name: 'Koma Back Room' });
    expect(link).toHaveAttribute('href', '/place/loob-2');
    const card = screen.getByTestId('space-card');
    expect(card).toHaveTextContent('Venue');
    expect(card).toHaveTextContent('Berlin');
    expect(card).toHaveTextContent('A back room with a long table.');
    // No location yet: no distance and no "Show on the map".
    expect(card).not.toHaveTextContent(/away/);
    expect(screen.queryByRole('link', { name: /Show on the map/ })).toBeNull();
  });

  it('with location already allowed: nearest first, distances, and Show on the map only in your city', async () => {
    const NEAR = {
      ...PLACE,
      id: 'loob-near',
      name: 'Near Space',
      type: 'venue',
      city: 'Berlin',
      latitude: 52.495,
      longitude: 13.424,
    };
    const FAR = {
      ...PLACE,
      id: 'loob-far',
      name: 'Far Space',
      type: 'community',
      city: 'Lisbon',
      latitude: 38.722,
      longitude: -9.139,
    };
    const origPermissions = Object.getOwnPropertyDescriptor(navigator, 'permissions');
    const origGeo = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: async () => ({ state: 'granted' }) },
    });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (ok: any) =>
          ok({ coords: { latitude: 52.5, longitude: 13.42 } }),
      },
    });
    const { fetchMock } = makeFetch({ loans: [], loobricates: [FAR, NEAR] });
    (global as any).fetch = fetchMock;

    try {
      renderWithProviders(<LoobraryView />, signedIn);
      fireEvent.click(await screen.findByRole('button', { name: /^Spaces/ }));

      await waitFor(() => {
        const cards = screen.getAllByTestId('space-card');
        expect(cards[0]).toHaveTextContent('Near Space');
        expect(cards[1]).toHaveTextContent('Far Space');
      });

      const cards = screen.getAllByTestId('space-card');
      expect(cards[0]).toHaveTextContent(/Berlin · \d+ m away/);
      expect(cards[1]).toHaveTextContent(/Lisbon · [\d,]+(\.\d)? km away/);
      expect(
        screen.getByRole('link', { name: /Show on the map/ })
      ).toHaveAttribute('href', '/map?place=loob-near');
      // Only one card offers the map: the Lisbon space is not in Berlin.
      expect(screen.getAllByRole('link', { name: /Show on the map/ })).toHaveLength(1);
    } finally {
      if (origPermissions) Object.defineProperty(navigator, 'permissions', origPermissions);
      else delete (navigator as any).permissions;
      if (origGeo) Object.defineProperty(navigator, 'geolocation', origGeo);
      else delete (navigator as any).geolocation;
    }
  });
});
