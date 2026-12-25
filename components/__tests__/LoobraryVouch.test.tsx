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
const LOAN = {
  id: 'loan_done',
  resourceId: 'res_1',
  resourceTitle: 'Field Trowel',
  resourceKind: 'item',
  lenderAgentId: ME.id,
  borrowerAgentId: OTHER.id,
  status: 'completed',
  createdAt: '2026-12-24T10:00:00.000Z',
  updatedAt: '2026-12-24T11:00:00.000Z',
};

function makeFetch(vouched: string[]) {
  const calls: { url: string; method: string; body: any }[] = [];
  const json = (data: any, status = 200) =>
    Promise.resolve({ ok: status < 400, status, json: async () => data } as any);

  const fetchMock = jest.fn((input: any, init?: any) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method, body });
    if (url === '/api/auth/session') return json({});
    if (url.startsWith('/api/loobrary/resources')) return json({ resources: [] });
    if (url === '/api/loobrary/agents') return json({ agents: [ME, OTHER] });
    if (url === `/api/loobrary/agents/${ME.id}`) return json({ agent: ME, trust: TRUST });
    if (url === '/api/loobrary/loobricates') return json({ loobricates: [] });
    if (url.startsWith('/api/loobrary/loans?')) return json({ loans: [LOAN], vouchedLoanIds: vouched });
    if (url.startsWith('/api/loobrary/negotiations')) return json({ negotiations: [] });
    if (url === '/api/loobrary/vouch' && method === 'POST') return json({ ok: true });
    return json({ error: `unexpected ${method} ${url}` }, 500);
  });
  return { fetchMock, calls };
}

describe('LoobraryView vouch on a completed loan', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('loobrary_owner_id', OWNER);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete (global as any).fetch;
  });

  it('offers Vouch for the counterparty and posts it', async () => {
    const { fetchMock, calls } = makeFetch([]);
    (global as any).fetch = fetchMock;

    const { container } = renderWithProviders(<LoobraryView />);

    await waitFor(() => expect(screen.getByText(/Loans/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/Loans/));

    const btn = await screen.findByRole('button', { name: 'Vouch for Omar' });
    expect(container.querySelector('.loobrary-loan-sub')?.textContent).toContain('Completed');
    fireEvent.click(btn);

    await waitFor(() => {
      expect(calls.some((c) => c.method === 'POST' && c.url === '/api/loobrary/vouch')).toBe(true);
    });
    const post = calls.find((c) => c.method === 'POST' && c.url === '/api/loobrary/vouch');
    expect(post?.body).toEqual({ fromAgentId: ME.id, toAgentId: OTHER.id, loanId: LOAN.id });
  });

  it('shows Vouched instead of the button when already vouched', async () => {
    const { fetchMock } = makeFetch([LOAN.id]);
    (global as any).fetch = fetchMock;

    renderWithProviders(<LoobraryView />);

    await waitFor(() => expect(screen.getByText(/Loans/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/Loans/));

    await waitFor(() => {
      expect(screen.getByText(/Vouched/)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Vouch for/ })).toBeNull();
  });
});
