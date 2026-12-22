'use client';

import React, { useId, useRef, useState } from 'react';
import './AuthPanel.css';

interface AuthPanelProps {
  className?: string;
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
export default function AuthPanel({ className = '' }: AuthPanelProps) {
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

  const resetSentState = () => {
    setSent(false);
    setNotice(null);
    setDevLink(null);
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
        body: JSON.stringify({ email: address }),
      });
      const data = await response.json().catch(() => ({} as any));

      if (!response.ok) {
        setError(data?.error || 'Could not send the sign-in link. Please try again.');
      } else {
        setSent(true);
        if (data?.delivery === 'failed') {
          setNotice('Email could not be sent from this machine — use the link below to continue (dev only).');
        } else {
          setNotice(data?.message || `Check your inbox — we sent a sign-in link to ${address}.`);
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
          {busy ? 'Sending link…' : sent ? 'Link sent — check your inbox' : 'Email me a sign-in link'}
        </button>

        <p className="authPanelHint">
          No password needed — opening the link signs you in, or creates your account if you&apos;re new.
        </p>
      </form>
    </div>
  );
}
