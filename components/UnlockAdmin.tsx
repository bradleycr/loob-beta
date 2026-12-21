'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import './UnlockAdmin.css';

type UnlockKind = 'daemon' | 'loobricate';
type UnlockStatus = 'active' | 'redeemed' | 'revoked' | 'expired';

type UnlockView = {
  id: string;
  code: string;
  kind: UnlockKind;
  targetId: string;
  label?: string;
  note?: string;
  status: UnlockStatus;
  createdAt: string;
  expiresAt: string | null;
  maxRedemptions: number | null;
  redemptionCount: number;
  remaining: number | null;
};

type Community = {
  id: string;
  name: string;
  description?: string;
  loobricateId?: string;
};

const KEY_STORAGE = 'loob_unlock_admin_key';
const DAEMONS: { id: string; name: string }[] = [
  { id: 'logis', name: 'Logis' },
  { id: 'harmoni', name: 'Harmoni' },
  { id: 'nexus', name: 'Nexus' },
  { id: 'ash', name: 'Ash' },
  { id: 'scout', name: 'Scout' },
  { id: 'civis', name: 'Civis' },
];

function statusLabel(s: UnlockStatus): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function readStoredKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

function printTag(opts: { label: string; code: string; svg: string; url: string }) {
  if (typeof window === 'undefined') return;
  const win = window.open('', '_blank', 'width=520,height=680');
  if (!win) return;
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  win.document.write(
    `<!doctype html><html><head><title>${esc(opts.label || opts.code)} — Loob unlock</title>` +
      '<style>body{font-family:system-ui,-apple-system,sans-serif;margin:2rem;text-align:center;color:#111}' +
      'svg{width:320px;height:320px}h1{font-size:1.25rem;margin:0 0 .25rem}' +
      'p{font-size:.85rem;color:#444;word-break:break-all}code{font-size:.8rem}</style></head><body>' +
      `<h1>${esc(opts.label || 'Loob unlock')}</h1>` +
      '<div id="qr"></div>' +
      `<p>${esc(opts.url)}</p><p><code>${esc(opts.code)}</code></p>` +
      '</body></html>'
  );
  const holder = win.document.getElementById('qr');
  if (holder) holder.innerHTML = opts.svg;
  win.document.close();
  win.focus();
  win.print();
}

export default function UnlockAdmin() {
  const [adminKey, setAdminKey] = useState('');
  const [unlocks, setUnlocks] = useState<UnlockView[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | UnlockStatus>('all');
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Mint form state
  const [kind, setKind] = useState<UnlockKind>('daemon');
  const [targetId, setTargetId] = useState(DAEMONS[0].id);
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [singleUse, setSingleUse] = useState(true);
  const [maxRedemptions, setMaxRedemptions] = useState('1');
  const [expiresAt, setExpiresAt] = useState('');
  const [minting, setMinting] = useState(false);
  const [mintError, setMintError] = useState<string | null>(null);
  const [minted, setMinted] = useState<{
    code: string;
    label: string;
    url: string;
    qrSvg: string;
  } | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  useEffect(() => {
    setAdminKey(readStoredKey());
  }, []);

  const rememberKey = (value: string) => {
    setAdminKey(value);
    try {
      if (value) window.sessionStorage.setItem(KEY_STORAGE, value);
      else window.sessionStorage.removeItem(KEY_STORAGE);
    } catch {
      /* sessionStorage may be unavailable; the key still works for this page view */
    }
  };

  const loadUnlocks = useCallback(async () => {
    setListError(null);
    try {
      const qs = statusFilter === 'all' ? '' : `?status=${statusFilter}`;
      const res = await fetch(`/api/loobrary/unlocks${qs}`, { cache: 'no-store' });
      const body = await res.json();
      if (!res.ok) {
        setListError(body?.error || 'Could not load unlock tags.');
        return;
      }
      setUnlocks(Array.isArray(body?.unlocks) ? body.unlocks : []);
    } catch {
      setListError('Could not reach Loob. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadUnlocks();
  }, [loadUnlocks]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/loobrary/communities', { cache: 'no-store' });
        if (!res.ok) return;
        const body = await res.json();
        if (!cancelled && Array.isArray(body?.communities)) {
          setCommunities(body.communities);
        }
      } catch {
        /* non-fatal: minting loobricate tags still possible via manual id if list is empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const targetOptions = useMemo(() => {
    if (kind === 'daemon') return DAEMONS;
    return communities.map((c) => ({
      id: c.id,
      name: c.loobricateId ? `${c.name} (${c.loobricateId})` : c.name,
    }));
  }, [kind, communities]);

  useEffect(() => {
    if (kind === 'loobricate') {
      if (communities.length > 0 && !communities.some((c) => c.id === targetId)) {
        setTargetId(communities[0].id);
      } else if (communities.length === 0 && !targetId.startsWith('com_')) {
        setTargetId('');
      }
    } else if (!DAEMONS.some((d) => d.id === targetId)) {
      setTargetId(DAEMONS[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, communities]);

  const mint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (minting) return;
    setMintError(null);
    if (!adminKey.trim()) {
      setMintError('Enter the unlock admin key first — it is kept in this browser tab only.');
      return;
    }
    if (!targetId.trim()) {
      setMintError('Pick a target for the tag.');
      return;
    }
    const payload: Record<string, unknown> = {
      kind,
      targetId: targetId.trim(),
      label: label.trim() || undefined,
      note: note.trim() || undefined,
    };
    if (singleUse) {
      payload.singleUse = true;
    } else {
      const n = Number(maxRedemptions);
      if (Number.isFinite(n) && n > 1) payload.maxRedemptions = Math.floor(n);
    }
    if (expiresAt) {
      const d = new Date(expiresAt);
      if (!Number.isNaN(d.getTime())) payload.expiresAt = d.toISOString();
    }

    setMinting(true);
    try {
      const res = await fetch('/api/loobrary/unlocks', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-loob-admin-key': adminKey.trim(),
        },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        setMintError(
          res.status === 401
            ? 'Admin key was not accepted. Check it against LOOB_UNLOCK_ADMIN_KEY in the deployment settings.'
            : body?.error || 'Could not mint this unlock tag.'
        );
        return;
      }
      const unlock = body?.unlock as UnlockView | undefined;
      if (!unlock) {
        setMintError('Unexpected response while minting the unlock tag.');
        return;
      }
      const webUrl = body?.urls?.web || body?.tagPayload || `${window.location.origin}/u/${unlock.code}`;
      setMinted({
        code: unlock.code,
        label: unlock.label || label.trim() || unlock.targetId,
        url: webUrl,
        qrSvg: body?.qrSvg || '',
      });
      setLabel('');
      setNote('');
      await loadUnlocks();
    } catch {
      setMintError('Could not reach Loob. Check your connection and try again.');
    } finally {
      setMinting(false);
    }
  };

  const showQr = async (unlock: UnlockView) => {
    setActionError(null);
    try {
      const res = await fetch(`/api/loobrary/unlocks/${encodeURIComponent(unlock.code)}/qr`, {
        cache: 'no-store',
      });
      const body = await res.json();
      if (!res.ok || !body?.svg) {
        setActionError(body?.error || 'Could not load the QR code for that tag.');
        return;
      }
      setMinted({
        code: unlock.code,
        label: unlock.label || unlock.targetId,
        url: body.payload || body.deepLink || `${window.location.origin}/u/${unlock.code}`,
        qrSvg: body.svg,
      });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch {
      setActionError('Could not reach Loob. Check your connection and try again.');
    }
  };

  const revoke = async (unlock: UnlockView) => {
    if (typeof window !== 'undefined') {
      const ok = window.confirm(
        `Revoke unlock "${unlock.label || unlock.code}"? Anyone holding the tag will no longer be able to redeem it.`
      );
      if (!ok) return;
    }
    setActionError(null);
    setRevoking(unlock.code);
    try {
      const res = await fetch(`/api/loobrary/unlocks/${encodeURIComponent(unlock.code)}/revoke`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-loob-admin-key': adminKey.trim(),
        },
        body: JSON.stringify({ by: 'unlocks-page', reason: 'revoked from /unlocks' }),
      });
      const body = await res.json();
      if (!res.ok) {
        setActionError(
          res.status === 401
            ? 'Admin key was not accepted, so the tag was not revoked.'
            : body?.error || 'Could not revoke that unlock tag.'
        );
        return;
      }
      await loadUnlocks();
    } catch {
      setActionError('Could not reach Loob. Check your connection and try again.');
    } finally {
      setRevoking(null);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* clipboard may be blocked; the code is selectable on screen */
    }
  };

  return (
    <main className="unlock-admin">
      <div className="unlock-admin-inner">
        <header className="unlock-admin-head">
          <div>
            <span className="unlock-admin-kicker">Loobrary</span>
            <h1 className="unlock-admin-title">Unlock tags</h1>
            <p className="unlock-admin-sub">
              Mint QR / NFC tags that hand a companion or a loobricate to anyone who scans them — no app login
              needed on the redeeming side. Agents can also redeem with the API; see the{' '}
              <a href="/api/loobrary" target="_blank" rel="noreferrer">
                API index
              </a>
              .
            </p>
          </div>
          <Link href="/" className="unlock-admin-btn">
            Back to Loob
          </Link>
        </header>

        {/* Admin key */}
        <section className="unlock-admin-panel">
          <label className="unlock-admin-field">
            <span>Admin key</span>
            <input
              type="password"
              value={adminKey}
              onChange={(e) => rememberKey(e.target.value)}
              placeholder="LOOB_UNLOCK_ADMIN_KEY"
              autoComplete="off"
              spellCheck={false}
              aria-label="Admin key"
            />
          </label>
          <p className="unlock-admin-hint">
            Needed to mint and revoke tags. Kept in this browser tab only (cleared when the tab closes) and sent
            as the <code>x-loob-admin-key</code> header; it is never stored on the server beyond your deployment
            settings.
          </p>
        </section>

        {/* Minted result */}
        {minted && (
          <section className="unlock-admin-result" aria-live="polite">
            <div className="unlock-admin-result-head">
              <div>
                <span className="unlock-admin-kicker">Tag ready</span>
                <h2>{minted.label}</h2>
              </div>
              <button type="button" className="unlock-admin-brand" onClick={() => setMinted(null)}>
                Dismiss
              </button>
            </div>
            <div className="unlock-admin-result-body">
              <div
                className="unlock-admin-qr"
                // SVG comes from the Loob unlock API (getUnlockQr); safe to inline for screen + print.
                dangerouslySetInnerHTML={{ __html: minted.qrSvg }}
              />
              <div className="unlock-admin-result-meta">
                <label className="unlock-admin-field">
                  <span>Code</span>
                  <input readOnly value={minted.code} onFocus={(e) => e.currentTarget.select()} />
                </label>
                <label className="unlock-admin-field">
                  <span>Link</span>
                  <input readOnly value={minted.url} onFocus={(e) => e.currentTarget.select()} />
                </label>
                <div className="unlock-admin-actions">
                  <button type="button" className="unlock-admin-btn" onClick={() => copy(minted.code)}>
                    Copy code
                  </button>
                  <button type="button" className="unlock-admin-btn" onClick={() => copy(minted.url)}>
                    Copy link
                  </button>
                  <button
                    type="button"
                    className="unlock-admin-btn unlock-admin-btn-primary"
                    onClick={() =>
                      printTag({
                        label: minted.label,
                        code: minted.code,
                        svg: minted.qrSvg,
                        url: minted.url,
                      })
                    }
                  >
                    Print tag
                  </button>
                </div>
                <p className="unlock-admin-hint">
                  For an NFC sticker: write the bare code (<code>{minted.code}</code>) as an NDEF text record, or the
                  link above as a URL record. The bare code fits an NTAG213.
                </p>
              </div>
            </div>
          </section>
        )}

        <div className="unlock-admin-grid">
          {/* Mint form */}
          <section className="unlock-admin-panel">
            <h2>Mint a new tag</h2>
            <form className="unlock-admin-form" onSubmit={mint}>
              <div className="unlock-admin-seg" role="group" aria-label="Tag kind">
                <button
                  type="button"
                  className={kind === 'daemon' ? 'active' : ''}
                  onClick={() => setKind('daemon')}
                >
                  Companion
                </button>
                <button
                  type="button"
                  className={kind === 'loobricate' ? 'active' : ''}
                  onClick={() => setKind('loobricate')}
                >
                  Loobricate
                </button>
              </div>

              <label className="unlock-admin-field">
                <span>{kind === 'daemon' ? 'Companion' : 'Loobricate'}</span>
                {kind === 'daemon' ? (
                  <select
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    aria-label="Tag target"
                  >
                    {DAEMONS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.id})
                      </option>
                    ))}
                  </select>
                ) : targetOptions.length > 0 ? (
                  <select
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    aria-label="Tag target"
                  >
                    {targetOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    placeholder="com_… community id"
                    aria-label="Tag target"
                  />
                )}
              </label>

              <label className="unlock-admin-field">
                <span>Label (shown on the tag sheet)</span>
                <input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Scout — find me at the commons"
                  maxLength={80}
                />
              </label>

              <label className="unlock-admin-field">
                <span>Note (optional)</span>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="A line shown on the unlock page"
                  maxLength={140}
                />
              </label>

              <div className="unlock-admin-row">
                <label className="unlock-admin-check">
                  <input
                    type="checkbox"
                    checked={singleUse}
                    onChange={(e) => setSingleUse(e.target.checked)}
                  />
                  <span>Single use</span>
                </label>
                {!singleUse && (
                  <label className="unlock-admin-field unlock-admin-field-inline">
                    <span>Max redemptions</span>
                    <input
                      type="number"
                      min={2}
                      max={1000}
                      value={maxRedemptions}
                      onChange={(e) => setMaxRedemptions(e.target.value)}
                    />
                  </label>
                )}
              </div>

              <label className="unlock-admin-field">
                <span>Expires (optional)</span>
                <input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </label>

              {mintError && (
                <div className="unlock-admin-error" role="alert">
                  {mintError}
                </div>
              )}

              <button
                type="submit"
                className="unlock-admin-btn unlock-admin-btn-primary unlock-admin-mint"
                disabled={minting}
              >
                {minting ? 'Minting…' : 'Mint unlock tag'}
              </button>
            </form>
          </section>

          {/* Existing tags */}
          <section className="unlock-admin-panel">
            <div className="unlock-admin-list-head">
              <h2>Existing tags</h2>
              <div className="unlock-admin-filters" role="group" aria-label="Filter by status">
                {(['all', 'active', 'redeemed', 'revoked', 'expired'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={statusFilter === s ? 'active' : ''}
                    onClick={() => setStatusFilter(s)}
                  >
                    {s === 'all' ? 'All' : statusLabel(s)}
                  </button>
                ))}
              </div>
            </div>

            {actionError && (
              <div className="unlock-admin-error" role="alert">
                {actionError}
              </div>
            )}
            {listError && (
              <div className="unlock-admin-error" role="alert">
                {listError}
              </div>
            )}

            {loading ? (
              <p className="unlock-admin-hint">Loading unlock tags…</p>
            ) : unlocks.length === 0 ? (
              <p className="unlock-admin-empty">No unlock tags yet.</p>
            ) : (
              <ul className="unlock-admin-list">
                {unlocks.map((u) => (
                  <li key={u.code} className="unlock-admin-item">
                    <div className="unlock-admin-item-main">
                      <div className="unlock-admin-item-title">
                        <strong>{u.label || u.code}</strong>
                        <span className={`unlock-admin-badge status-${u.status}`}>{statusLabel(u.status)}</span>
                      </div>
                      <p className="unlock-admin-item-meta">
                        {u.kind === 'daemon' ? 'Companion' : 'Loobricate'} · {u.targetId} ·{' '}
                        {u.redemptionCount}
                        {u.maxRedemptions ? `/${u.maxRedemptions}` : ''} redeemed · {formatDate(u.createdAt)}
                      </p>
                      <p className="unlock-admin-item-code">
                        <code>{u.code}</code>
                      </p>
                    </div>
                    <div className="unlock-admin-item-actions">
                      <button type="button" className="unlock-admin-btn" onClick={() => showQr(u)}>
                        QR
                      </button>
                      <a
                        className="unlock-admin-btn"
                        href={`/u/${encodeURIComponent(u.code)}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open
                      </a>
                      {u.status === 'active' && (
                        <button
                          type="button"
                          className="unlock-admin-btn unlock-admin-btn-danger"
                          onClick={() => revoke(u)}
                          disabled={revoking === u.code}
                        >
                          {revoking === u.code ? 'Revoking…' : 'Revoke'}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
