'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import './UnlockLanding.css';

type UnlockView = {
  code: string;
  kind: 'daemon' | 'loobricate';
  targetId: string;
  label?: string;
  note?: string;
  status: 'active' | 'redeemed' | 'revoked' | 'expired';
  redemptionCount: number;
  remaining: number | null;
};

type Target = {
  kind: 'daemon' | 'loobricate';
  id: string;
  name: string;
  description?: string;
  role?: string;
  icon?: string;
  accent?: string;
};

type Preview = {
  unlock: UnlockView;
  target: Target;
  canRedeem: boolean;
  hint: string;
};

const OWNER_KEY = 'loobrary_owner_id';

function readOwnerId(): string {
  if (typeof window === 'undefined') return 'web:anonymous';
  try {
    const existing = window.localStorage.getItem(OWNER_KEY);
    if (existing && existing.trim()) return existing.trim();
    const fresh = `web:${crypto.randomUUID()}`;
    window.localStorage.setItem(OWNER_KEY, fresh);
    return fresh;
  } catch {
    return `web:${Math.random().toString(36).slice(2, 10)}`;
  }
}

export default function UnlockLanding({ code }: { code: string }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ agentName?: string; alreadyRedeemed?: boolean } | null>(null);
  const [origin, setOrigin] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/loobrary/unlocks/${encodeURIComponent(code)}`, { cache: 'no-store' });
      const body = await res.json();
      if (!res.ok) {
        setError(body?.error || 'This unlock code was not recognised.');
        return;
      }
      setPreview(body as Preview);
    } catch {
      setError('Could not reach Loob. Check your connection and try again.');
    }
  }, [code]);

  useEffect(() => {
    setOrigin(window.location.origin);
    void load();
  }, [load]);

  const redeem = async () => {
    if (!preview?.canRedeem || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/loobrary/unlocks/${encodeURIComponent(code)}/redeem`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ownerId: readOwnerId(),
          name: name.trim() || 'Loob explorer',
          via: 'link',
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body?.error || 'Could not redeem this unlock.');
        return;
      }
      setDone({ agentName: body?.agent?.name, alreadyRedeemed: Boolean(body?.alreadyRedeemed) });
      await load();
    } catch {
      setError('Could not reach Loob. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="unlock-page">
      <div className="unlock-card">
        <span className="unlock-kicker">Loob unlock</span>

        {!preview && !error && <p className="unlock-muted">Reading unlock tag…</p>}

        {error && (
          <div className="unlock-error" role="alert">
            {error}
          </div>
        )}

        {preview && (
          <>
            <div className="unlock-target">
              {preview.target.kind === 'daemon' && preview.target.icon && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="unlock-art" src={preview.target.icon} alt={preview.target.name} />
              )}
              <div>
                <h1 className="unlock-title">{preview.target.name}</h1>
                <p className="unlock-sub">
                  {preview.target.kind === 'daemon'
                    ? `Companion${preview.target.role ? ` · ${preview.target.role}` : ''}`
                    : 'Loobricate'}
                </p>
              </div>
            </div>

            {preview.target.description && <p className="unlock-desc">{preview.target.description}</p>}
            {preview.unlock.note && <p className="unlock-note">“{preview.unlock.note}”</p>}

            {done ? (
              <div className="unlock-success" role="status">
                <strong>{done.alreadyRedeemed ? 'Already yours.' : 'Unlocked.'}</strong>{' '}
                {preview.target.kind === 'daemon'
                  ? `${done.agentName || 'Your agent'} now travels with ${preview.target.name}.`
                  : `${done.agentName || 'Your agent'} joined ${preview.target.name}.`}
                <Link className="unlock-link" href="/">
                  Open Loob
                </Link>
              </div>
            ) : preview.canRedeem ? (
              <>
                <label className="unlock-field">
                  <span>Name your agent</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Scout of Kreuzberg"
                    maxLength={60}
                  />
                </label>
                <button className="unlock-cta" onClick={redeem} disabled={busy}>
                  {busy
                    ? 'Unlocking…'
                    : preview.target.kind === 'daemon'
                      ? `Unlock ${preview.target.name}`
                      : `Join ${preview.target.name}`}
                </button>
                {preview.unlock.remaining !== null && (
                  <p className="unlock-muted">
                    {preview.unlock.remaining} of {preview.unlock.remaining + preview.unlock.redemptionCount}{' '}
                    unlocks left.
                  </p>
                )}
              </>
            ) : (
              <p className="unlock-muted">{preview.hint}</p>
            )}

            <details className="unlock-headless">
              <summary>Using your own agent instead?</summary>
              <p>{preview.hint}</p>
{origin && (
                <code>
                  {`curl -X POST ${origin}/api/loobrary/unlocks/${preview.unlock.code}/redeem -H 'content-type: application/json' -d '{"agentId":"agt_yourAgentId"}'`}
                </code>
              )}
            </details>
          </>
        )}
      </div>
    </main>
  );
}
