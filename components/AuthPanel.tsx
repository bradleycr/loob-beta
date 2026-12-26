'use client';

import React, { useId, useRef, useState } from 'react';
import { nextPathOrHome } from '@/lib/signInReturn';
import './AuthPanel.css';

interface AuthPanelProps {
  className?: string;
  /** Checked in-app path to return to after signing in (e.g. /place/ID). Defaults to the map. */
  next?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * AuthPanel — the one email-first way into Loob, used by the login screen and the
 * Add page's sign-in gate.
 *
 * There are no passwords and no separate sign-up: every account enters through a
 * one-time link emailed to the address. Opening the link signs in an existing
 * account, or creates it on first sight — the same flow as foresight-matchmaker.
 */
export default function AuthPanel({ className = '', next }: AuthPanelProps) {
  // Never trust the caller: the path sent with the request is checked again
  // here and on the server, and the server's answer wins after the code.
  const nextPath = nextPathOrHome(next);
  const uid = useId();
  const emailId = `${uid}-email`;
  const errorId = `${uid}-error`;
  const emailRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'email' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const resetSentState = () => {
    setSent(false);
    setNotice(null);
    setDevLink(null);
    setCode('');
    setCodeError(null);
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    const address = email.trim().toLowerCase();
    if (!/^\d{6}$/.test(code)) {
      setCodeError('Enter the 6-digit code from the email.');
      return;
    }
    setCodeBusy(true);
    try {
      const response = await fetch('/api/auth/magic-link/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address, code }),
      });
      const data = await response.json().catch(() => ({} as any));
      if (!response.ok) {
        setCodeError(data?.error || 'That code did not work. Try again.');
        setCodeBusy(false);
        return;
      }
      // Come back to the place (or screen) this sign-in started from.
      window.location.assign(nextPathOrHome(data?.next ?? nextPath));
    } catch {
      setCodeError('Could not sign in. Check your connection and try again.');
      setCodeBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorField(null);
    resetSentState();

    const address = email.trim().toLowerCase();
    if (!address || !EMAIL_RE.test(address)) {
      setErrorField('email');
      setError('Enter a valid email address.');
      emailRef.current?.focus();
      return;
    }

    setBusy(true);
    try {
      const response = await fetch('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address, next: nextPath }),
      });
      const data = await response.json().catch(() => ({} as any));

      if (!response.ok) {
        setError(data?.error || 'Could not send the sign-in link. Please try again.');
      } else {
        setSent(true);
        if (data?.delivery === 'failed') {
          setNotice('Email could not be sent from this machine. Use the link below to continue (dev only).');
        } else {
          setNotice(data?.message || `Check your inbox. We sent a sign-in link to ${address}.`);
        }
        if (data?.devLink) setDevLink(data.devLink);
      }
    } catch {
      setError('Could not send the sign-in link. Please try again.');
    }
    setBusy(false);
  };

  return (
    <div className={`authPanel ${className}`.trim()}>
      <form className="authPanelForm" onSubmit={handleSubmit} noValidate>
        <div className="authPanelField">
          <label className="authPanelLabel" htmlFor={emailId}>
            Email
          </label>
          <input
            id={emailId}
            ref={emailRef}
            className="authPanelInput"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
            aria-label="Email address"
            aria-invalid={errorField === 'email' || undefined}
            aria-describedby={error ? errorId : undefined}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errorField === 'email') setErrorField(null);
              if (sent) resetSentState();
            }}
            disabled={busy}
          />
        </div>

        {error && (
          <p id={errorId} className="authPanelError" role="alert">
            {error}
          </p>
        )}

        {notice && (
          <div className="authPanelNotice" role="status">
            <p>{notice}</p>
            {devLink && (
              <a className="authPanelDevLink" href={devLink}>
                Open sign-in link (dev)
              </a>
            )}
          </div>
        )}

        <button type="submit" className="authPanelPrimaryBtn" disabled={busy || sent}>
          {busy ? 'Sending link…' : sent ? 'Email sent, check your inbox' : 'Email me a sign-in link'}
        </button>

        <p className="authPanelHint">
          No password needed. Open the link in the email and you stay signed in for 30 days.
        </p>
      </form>

        {sent && (
          <form className="authPanelCodeForm" onSubmit={handleCodeSubmit} noValidate>
            <label className="authPanelLabel" htmlFor={`${uid}-code`}>
              Sign-in code
            </label>
            <div className="authPanelCodeRow">
              <input
                id={`${uid}-code`}
                className="authPanelInput authPanelCodeInput"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="000000"
                aria-label="Sign-in code"
                aria-invalid={Boolean(codeError) || undefined}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (codeError) setCodeError(null);
                }}
                disabled={codeBusy}
              />
              <button type="submit" className="authPanelCodeBtn" disabled={codeBusy || code.length !== 6}>
                {codeBusy ? 'Signing in…' : 'Sign in with code'}
              </button>
            </div>
            {codeError && (
              <p className="authPanelError" role="alert">
                {codeError}
              </p>
            )}
            <p className="authPanelHint">
              Enter the code from the email in the browser where you want to stay signed in for 30 days.
            </p>
          </form>
        )}

    </div>
  );
}
