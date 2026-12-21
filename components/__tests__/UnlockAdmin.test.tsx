import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import UnlockAdmin from '../UnlockAdmin';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

type MockResponse = { ok: boolean; status: number; json: () => Promise<unknown> };

const jsonResponse = (body: unknown, status = 200): MockResponse => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

const existingUnlock = {
  id: 'unl_1',
  code: 'loobu-existingcodeAAAAAAAA',
  kind: 'daemon',
  targetId: 'scout',
  label: 'Desk scout',
  status: 'active',
  createdAt: '2026-12-20T10:00:00.000Z',
  expiresAt: null,
  maxRedemptions: 1,
  redemptionCount: 0,
  remaining: 1,
};

const mintedUnlock = {
  id: 'unl_2',
  code: 'loobu-freshcodeBBBBBBBBBBB',
  kind: 'daemon',
  targetId: 'logis',
  label: 'Kitchen logis',
  status: 'active',
  createdAt: '2026-12-21T10:00:00.000Z',
  expiresAt: null,
  maxRedemptions: 1,
  redemptionCount: 0,
  remaining: 1,
};

function installFetch(options: { unlockList?: unknown[]; mintResponse?: { status: number; body: unknown } } = {}) {
  const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('/api/loobrary/unlocks') && (!init || !init.method || init.method === 'GET')) {
      if (url.endsWith('/qr')) {
        return jsonResponse({ svg: '<svg data-testid="qr"></svg>', payload: 'https://example.test/u/loobu-x' });
      }
      if (url.includes('loobu-existingcodeAAAAAAAA')) {
        return jsonResponse({ unlock: existingUnlock, canRedeem: true });
      }
      return jsonResponse({ unlocks: options.unlockList ?? [existingUnlock] });
    }
    if (url === '/api/loobrary/unlocks' && init?.method === 'POST') {
      const res = options.mintResponse ?? {
        status: 201,
        body: {
          unlock: mintedUnlock,
          urls: { web: 'https://loob.test/u/loobu-freshcodeBBBBBBBBBBB' },
          qrSvg: '<svg data-testid="minted-qr"></svg>',
        },
      };
      return jsonResponse(res.body, res.status);
    }
    if (url.includes('/revoke') && init?.method === 'POST') {
      return jsonResponse({ unlock: { ...existingUnlock, status: 'revoked' } });
    }
    if (url === '/api/loobrary/communities') {
      return jsonResponse({ communities: [{ id: 'com_loob_beta_commons', name: 'Loob Beta Commons' }] });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  });
  (globalThis as unknown as { fetch: typeof fetchMock }).fetch = fetchMock;
  return fetchMock;
}

describe('UnlockAdmin', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    (window as unknown as { confirm: jest.Mock }).confirm = jest.fn(() => true);
  });

  it('loads existing unlock tags and restores the admin key from the tab session', async () => {
    window.sessionStorage.setItem('loob_unlock_admin_key', 'test-admin-key');
    installFetch();
    render(<UnlockAdmin />);

    expect(await screen.findByText('Desk scout')).toBeInTheDocument();
    expect(screen.getByText('loobu-existingcodeAAAAAAAA')).toBeInTheDocument();
    expect(screen.getByLabelText('Admin key')).toHaveValue('test-admin-key');
  });

  it('mints a tag with the admin key header and shows the QR result', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetch();
    render(<UnlockAdmin />);
    await screen.findByText('Desk scout');

    await user.type(screen.getByLabelText('Admin key'), 'test-admin-key');
    await user.type(screen.getByPlaceholderText(/Scout — find me/), 'Kitchen logis');
    await user.click(screen.getByRole('button', { name: 'Mint unlock tag' }));

    expect(await screen.findByText('Tag ready')).toBeInTheDocument();
    expect(screen.getByDisplayValue('loobu-freshcodeBBBBBBBBBBB')).toBeInTheDocument();
    expect(screen.getByTestId('minted-qr')).toBeInTheDocument();

    const mintCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url) === '/api/loobrary/unlocks' && init?.method === 'POST'
    );
    expect(mintCall).toBeTruthy();
    const headers = (mintCall?.[1]?.headers ?? {}) as Record<string, string>;
    expect(headers['x-loob-admin-key']).toBe('test-admin-key');
    const payload = JSON.parse(String(mintCall?.[1]?.body));
    expect(payload).toMatchObject({ kind: 'daemon', targetId: 'logis', label: 'Kitchen logis', singleUse: true });
  });

  it('explains a rejected admin key instead of pretending the mint worked', async () => {
    const user = userEvent.setup();
    installFetch({ mintResponse: { status: 401, body: { error: 'unauthorized' } } });
    render(<UnlockAdmin />);
    await screen.findByText('Desk scout');

    await user.type(screen.getByLabelText('Admin key'), 'wrong-key');
    await user.click(screen.getByRole('button', { name: 'Mint unlock tag' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Admin key was not accepted/);
    expect(screen.queryByText('Tag ready')).not.toBeInTheDocument();
  });

  it('revokes an active tag after confirmation', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetch();
    render(<UnlockAdmin />);
    await screen.findByText('Desk scout');

    await user.type(screen.getByLabelText('Admin key'), 'test-admin-key');
    await user.click(screen.getByRole('button', { name: 'Revoke' }));

    await waitFor(() => {
      const revokeCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/revoke'));
      expect(revokeCall).toBeTruthy();
    });
    const revokeCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/revoke'));
    const headers = (revokeCall?.[1]?.headers ?? {}) as Record<string, string>;
    expect(headers['x-loob-admin-key']).toBe('test-admin-key');
  });
});
