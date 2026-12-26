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
        body: JSON.stringify({ email: 'test@example.com', next: '/' }),
      });
    });

    expect(await screen.findByRole('status')).toHaveTextContent('we sent a sign-in link to test@example.com');
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
  });

  it('sends a checked in-app path with the link request and lands on it after the code', async () => {
    const originalLocation = window.location;
    const assign = jest.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, assign },
    });
    const fetchMock = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, delivery: 'email', message: 'Check your inbox.' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true, user: { userId: 'user-1' }, next: '/place/loob-place-futura-house' }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;
    const user = userEvent.setup();
    render(<AuthPanel next="/place/loob-place-futura-house" />);

    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.click(screen.getByRole('button', { name: /Email me a sign-in link/i }));

    await waitFor(() =>
      expect(fetchMock.mock.calls[0][1].body).toBe(
        JSON.stringify({ email: 'ada@example.com', next: '/place/loob-place-futura-house' })
      )
    );

    const codeInput = await screen.findByLabelText('Sign-in code');
    await user.type(codeInput, '123456');
    await user.click(screen.getByRole('button', { name: /Sign in with code/i }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/place/loob-place-futura-house'));
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  it('never sends an outside address as the return target', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, delivery: 'email', message: 'Check your inbox.' }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    const user = userEvent.setup();
    render(<AuthPanel next="https://evil.example/steal" />);

    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.click(screen.getByRole('button', { name: /Email me a sign-in link/i }));

    await waitFor(() =>
      expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ email: 'ada@example.com', next: '/' }))
    );
  });

  it('accepts the six-digit code in the browser where the user wants the cookie', async () => {
    const fetchMock = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, delivery: 'email', message: 'Check your inbox.' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true, user: { userId: 'user-1', pseudonym: 'Ada' } }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;
    const user = userEvent.setup();
    render(<AuthPanel />);

    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.click(screen.getByRole('button', { name: /Email me a sign-in link/i }));

    const codeInput = await screen.findByLabelText('Sign-in code');
    await user.type(codeInput, '123456');
    await user.click(screen.getByRole('button', { name: /Sign in with code/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/auth/magic-link/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ada@example.com', code: '123456' }),
      })
    );
  });
});
