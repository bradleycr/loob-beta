import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { AgentTokensModal } from '../AgentTokensModal';

const fetchMock = jest.fn();

function jsonResponse(body: any, ok = true) {
  return Promise.resolve({ ok, json: async () => body });
}

describe('AgentTokensModal', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('loads tokens, shows a newly minted token once, and revokes it', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();

    fetchMock
      .mockReturnValueOnce(jsonResponse({ tokens: [] }))
      .mockReturnValueOnce(
        jsonResponse({
          token: 'loob_mem_new-secret-value',
          tokenInfo: {
            id: 'mtok_1',
            label: 'Claude Code',
            prefix: 'loob_mem_new-secr',
            createdAt: '2026-12-24T10:00:00.000Z',
          },
        }),
      )
      .mockReturnValueOnce(jsonResponse({ success: true }));

    render(<AgentTokensModal onClose={onClose} />);

    await waitFor(() => expect(screen.getByText(/no tokens yet/i)).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith('/api/account/memory-tokens', { cache: 'no-store' });

    await user.type(screen.getByLabelText('Token label'), 'Claude Code');
    await user.click(screen.getByRole('button', { name: /create token/i }));

    await waitFor(() => expect(screen.getByText('loob_mem_new-secret-value')).toBeInTheDocument());
    expect(screen.getByText(/copy this token now/i)).toBeInTheDocument();
    expect(screen.getByText('Claude Code')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/account/memory-tokens', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'Claude Code' }),
    });

    await user.click(screen.getByRole('button', { name: /^revoke$/i }));

    await waitFor(() => expect(screen.queryByText('Claude Code')).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith('/api/account/memory-tokens?id=mtok_1', {
      method: 'DELETE',
    });
  });
});
