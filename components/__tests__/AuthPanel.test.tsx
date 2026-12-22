import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import AuthPanel from '../AuthPanel';

describe('AuthPanel (passwordless email link)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        delivery: 'email',
        message: 'Check your inbox — we sent a sign-in link to test@example.com.',
      }),
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('has no password field', () => {
    render(<AuthPanel />);
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Email me a sign-in link/i })).toBeInTheDocument();
  });

  it('rejects an invalid email before calling the API', async () => {
    const user = userEvent.setup();
    render(<AuthPanel />);

    await user.type(screen.getByLabelText('Email address'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: /Email me a sign-in link/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid email address.');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('requests one magic link that both signs in and creates an account', async () => {
    const user = userEvent.setup();
    render(<AuthPanel />);

    await user.type(screen.getByLabelText('Email address'), 'Test@Example.com');
    await user.click(screen.getByRole('button', { name: /Email me a sign-in link/i }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'test@example.com' }),
      });
    });

    expect(await screen.findByRole('status')).toHaveTextContent('we sent a sign-in link to test@example.com');
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
  });
});
