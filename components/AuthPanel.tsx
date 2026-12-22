'use client';

import React, { useId, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import './AuthPanel.css';

type AuthMode = 'signin' | 'signup';

interface AuthPanelProps {
  /** Which form to show first. Defaults to sign in. */
  initialMode?: AuthMode;
  /** Show the Sign in / Create account toggle inside the panel. Defaults to true. */
  allowModeSwitch?: boolean;
  /** Called after a successful sign in, sign up or magic-link verification starts. */
  onSuccess?: (user: any) => void;
  /** Optional "Forgot password?" handler (rendered only when provided, in sign-in mode). */
  onForgotPassword?: () => void;
  className?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * AuthPanel — one small, modern auth surface used everywhere in Loob
 * (login screen, sign-up screen and the Add page's sign-in gate).
 *
 * Two ways in:
 *  - Email (or old pseudonym) + password, with optional sign-up (email + password + optional display name)
 *  - Password-free magic link: we email a one-time sign-in link (creates the account if it's new)
 */
export default function AuthPanel({
  initialMode = 'signin',
  allowModeSwitch = true,
  onSuccess,
  onForgotPassword,
  className = '',
}: AuthPanelProps) {
  const { login, refreshAuthState } = useAuth() as any;
  const uid = useId();
  const identifierId = `${uid}-identifier`;
  const displayNameId = `${uid}-display-name`;
  const passwordId = `${uid}-password`;
  const errorId = `${uid}-error`;
  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [errorField, setErrorField] = useState<'identifier' | 'password' | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState<'signin' | 'signup' | 'magic' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [magicSent, setMagicSent] = useState(false);

  const clearFeedback = () => {
    setError(null);
    setErrorField(null);
    setNotice(null);
    setDevLink(null);
    setMagicSent(false);
  };

  const switchMode = (next: AuthMode) => {
    if (next === mode || busy) return;
    clearFeedback();
    setMode(next);
    // If the field holds something that clearly isn't an email, don't carry it into the sign-up form.
    if (next === 'signup' && identifier && !identifier.includes('@')) setIdentifier('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const id = identifier.trim();

    if (mode === 'signin') {
      if (!id) {
        setErrorField('identifier');
        setError('Enter your email or pseudonym.');
        identifierRef.current?.focus();
        return;
      }
      if (!password) {
        setErrorField('password');
        setError('Enter your password.');
        passwordRef.current?.focus();
        return;
      }
      setBusy('signin');
      try {
        const result = await login({ identifier: id, password, isAnonymous: false });
        if (result?.success) {
          onSuccess?.(result.user);
          return; // keep the spinner while the app transitions
        }
        setError(
          result?.code === 'magic_link_required'
            ? 'This account signs in with an email link. Tap “Email me a sign-in link” below.'
            : result?.error || 'Could not sign in. Please try again.'
        );
      } catch {
        setError('Could not sign in. Please try again.');
      }
      setBusy(null);
      return;
    }

    // Sign up
    if (!id || !EMAIL_RE.test(id)) {
      setErrorField('identifier');
      setError('Enter a valid email address.');
      identifierRef.current?.focus();
      return;
    }
    if (password.length < 8) {
      setErrorField('password');
      setError('Password must be at least 8 characters.');
      passwordRef.current?.focus();
      return;
    }
    setBusy('signup');
    try {
      const response = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: id,
          password,
          ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
        }),
      });
      const data = await response.json().catch(() => ({} as any));

      if (!response.ok) {
        if (data?.code === 'duplicate_email') {
          setError('An account with this email already exists. Try signing in instead.');
        } else if (data?.code === 'duplicate_pseudonym') {
          setError('That display name is taken. Pick another one.');
        } else {
          setError(data?.error || 'Could not create your account. Please try again.');
        }
        setBusy(null);
        return;
      }

      // The signup response also sets the session cookie. Pull the fresh session into app state;
      // if that fails for any reason, fall back to a normal login with the same credentials.
      let sessionUser = data?.user || null;
      let authenticated = false;
      if (typeof refreshAuthState === 'function') {
        authenticated = await refreshAuthState();
      }
      if (!authenticated) {
        const fallback = await login({ identifier: id, password, isAnonymous: false });
        authenticated = !!fallback?.success;
        sessionUser = fallback?.user || sessionUser;
      }
      if (!authenticated) {
        setError('Your account was created, but signing in failed. Try logging in.');
        setBusy(null);
        return;
      }
      onSuccess?.(sessionUser);
      return; // keep busy while the app transitions
    } catch {
      setError('Could not create your account. Please try again.');
      setBusy(null);
    }
  };

  const handleMagicLink = async () => {
    clearFeedback();
    const id = identifier.trim().toLowerCase();
    if (!id || !EMAIL_RE.test(id)) {
      setErrorField('identifier');
      setError('Enter your email address and we’ll send you a sign-in link.');
      identifierRef.current?.focus();
      return;
    }
    setBusy('magic');
    try {
      const response = await fetch('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: id }),
      });
      const data = await response.json().catch(() => ({} as any));
      if (!response.ok) {
        setError(data?.error || 'Could not send the sign-in link. Please try again.');
      } else {
        setMagicSent(true);
        if (data?.delivery === 'failed') {
          setNotice('Email could not be sent from this machine — use the link below to continue (dev only).');
        } else {
          setNotice(data?.message || `Check your inbox — we sent a sign-in link to ${id}.`);
        }
        if (data?.devLink) setDevLink(data.devLink);
      }
    } catch {
      setError('Could not send the sign-in link. Please try again.');
    }
    setBusy(null);
  };

  const submitLabel =
    busy === 'signin'
      ? 'Signing in…'
      : busy === 'signup'
        ? 'Creating account…'
        : mode === 'signin'
          ? 'Log In'
          : 'Create account';

  return (
    <div className={`authPanel ${className}`.trim()}>
      {allowModeSwitch && (
        <div className="authPanelTabs" role="tablist" aria-label="Sign in or create an account">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            className={`authPanelTab ${mode === 'signin' ? 'isActive' : ''}`}
            onClick={() => switchMode('signin')}
            disabled={!!busy}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={`authPanelTab ${mode === 'signup' ? 'isActive' : ''}`}
            onClick={() => switchMode('signup')}
            disabled={!!busy}
          >
            Create account
          </button>
        </div>
      )}

      <form className="authPanelForm" onSubmit={handleSubmit} noValidate>
        <div className="authPanelField">
          <label className="authPanelLabel" htmlFor={identifierId}>
            {mode === 'signin' ? 'Email or pseudonym' : 'Email'}
          </label>
          <input
            id={identifierId}
            ref={identifierRef}
            className="authPanelInput"
            type={mode === 'signin' ? 'text' : 'email'}
            name="identifier"
            autoComplete={mode === 'signin' ? 'username' : 'email'}
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
            aria-label={mode === 'signin' ? 'Email or pseudonym' : 'Email'}
            aria-invalid={errorField === 'identifier' || undefined}
            aria-describedby={error ? errorId : undefined}
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              if (errorField === 'identifier') setErrorField(null);
              if (magicSent) {
                setMagicSent(false);
                setNotice(null);
                setDevLink(null);
              }
            }}
            disabled={!!busy}
          />
        </div>

        {mode === 'signup' && (
          <div className="authPanelField">
            <label className="authPanelLabel" htmlFor={displayNameId}>
              Display name <span className="authPanelOptional">optional</span>
            </label>
            <input
              id={displayNameId}
              className="authPanelInput"
              type="text"
              name="displayName"
              autoComplete="nickname"
              maxLength={32}
              placeholder="What should we call you?"
              aria-label="Display name (optional)"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={!!busy}
            />
          </div>
        )}

        <div className="authPanelField">
          <label className="authPanelLabel" htmlFor={passwordId}>Password</label>
          <div className="authPanelPasswordRow">
            <input
              id={passwordId}
              ref={passwordRef}
              className="authPanelInput"
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              placeholder={mode === 'signin' ? 'Your password' : 'At least 8 characters'}
              aria-label="Password"
              aria-invalid={errorField === 'password' || undefined}
              aria-describedby={error ? errorId : undefined}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorField === 'password') setErrorField(null);
              }}
              disabled={!!busy}
            />
            <button
              type="button"
              className="authPanelShowBtn"
              onClick={() => setShowPassword((prev) => !prev)}
              onMouseDown={(e) => e.preventDefault()}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              aria-controls={passwordId}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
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

        <button type="submit" className="authPanelPrimaryBtn" disabled={!!busy}>
          {submitLabel}
        </button>

        {mode === 'signin' && onForgotPassword && (
          <button
            type="button"
            className="authPanelTextBtn"
            onClick={onForgotPassword}
            disabled={!!busy}
          >
            Forgot password?
          </button>
        )}

        <div className="authPanelDivider">
          <span>or</span>
        </div>

        <button
          type="button"
          className="authPanelMagicBtn"
          onClick={handleMagicLink}
          disabled={!!busy || magicSent}
        >
          {busy === 'magic' ? 'Sending link…' : magicSent ? 'Link sent — check your inbox' : 'Email me a sign-in link'}
        </button>

        <p className="authPanelHint">
          No password needed — one tap signs you in or up.
        </p>
      </form>
    </div>
  );
}
