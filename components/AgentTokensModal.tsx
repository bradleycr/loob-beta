'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import './AgentTokensModal.css';

interface TokenInfo {
  id: string;
  label: string;
  prefix: string;
  createdAt?: string | null;
}

interface AgentTokensModalProps {
  onClose: () => void;
}

/**
 * Lets a signed-in member mint and revoke personal tokens for external agents
 * (CLI, MCP, scripts). Only the hash is stored server-side; the full token is
 * shown once at creation.
 */
export function AgentTokensModal({ onClose }: AgentTokensModalProps) {
  const [tokens, setTokens] = useState<TokenInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadTokens = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/account/memory-tokens', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not load tokens');
      setTokens(Array.isArray(data.tokens) ? data.tokens : []);
    } catch (err: any) {
      setError(err?.message || 'Could not load tokens');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTokens();
  }, [loadTokens]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const createToken = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    setCopied(false);
    try {
      const res = await fetch('/api/account/memory-tokens', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ label: label.trim() || 'External agent' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not create token');
      setFreshToken(data.token);
      if (data.tokenInfo) setTokens((prev) => [data.tokenInfo, ...prev]);
      setLabel('');
    } catch (err: any) {
      setError(err?.message || 'Could not create token');
    } finally {
      setCreating(false);
    }
  };

  const copyToken = async () => {
    if (!freshToken) return;
    try {
      await navigator.clipboard.writeText(freshToken);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Could not copy automatically — select and copy the token.');
    }
  };

  const revokeToken = async (id: string) => {
    setRevokingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/account/memory-tokens?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not revoke token');
      setTokens((prev) => prev.filter((t) => t.id !== id));
    } catch (err: any) {
      setError(err?.message || 'Could not revoke token');
    } finally {
      setRevokingId(null);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="atm-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="atm-card" role="dialog" aria-modal="true" aria-labelledby="atm-title">
        <header className="atm-head">
          <div>
            <p className="atm-eyebrow">Memory Bank access</p>
            <h3 id="atm-title">Agent tokens</h3>
          </div>
          <button type="button" className="atm-close" onClick={onClose} aria-label="Close agent tokens">
            ×
          </button>
        </header>

        <p className="atm-copy">
          Give an external agent — a CLI, MCP server or script — permission to read and
          write your Memory Bank. Each token only works for your account and can be
          revoked here at any time.
        </p>

        <div className="atm-create">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="What is it for? (e.g. Claude Code)"
            maxLength={60}
            aria-label="Token label"
          />
          <button type="button" className="atm-btn atm-btn--primary" onClick={createToken} disabled={creating}>
            {creating ? 'Creating…' : 'Create token'}
          </button>
        </div>

        {error && <div className="atm-error" role="alert">{error}</div>}

        {freshToken && (
          <div className="atm-fresh" role="status">
            <strong>Copy this token now — it will not be shown again.</strong>
            <div className="atm-fresh-row">
              <code>{freshToken}</code>
              <button type="button" className="atm-btn" onClick={copyToken}>
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p>
              Use it as <code>Authorization: Bearer &lt;token&gt;</code>, or set{' '}
              <code>LOOB_INGEST_KEY</code> for the CLI / MCP server.
            </p>
          </div>
        )}

        <div className="atm-list">
          {loading ? (
            <p className="atm-muted">Loading tokens…</p>
          ) : tokens.length === 0 ? (
            <p className="atm-muted">No tokens yet. Create one to connect an external agent.</p>
          ) : (
            tokens.map((token) => (
              <div key={token.id} className="atm-row">
                <div className="atm-row-copy">
                  <span className="atm-label">{token.label}</span>
                  <span className="atm-meta">
                    <code>{token.prefix}…</code>
                    {token.createdAt ? ` · ${new Date(token.createdAt).toLocaleDateString()}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className="atm-btn atm-btn--danger"
                  onClick={() => revokeToken(token.id)}
                  disabled={revokingId === token.id}
                >
                  {revokingId === token.id ? 'Revoking…' : 'Revoke'}
                </button>
              </div>
            ))
          )}
        </div>

        <details className="atm-help">
          <summary>How external agents use it</summary>
          <pre>{`curl -X POST https://loob.vercel.app/api/memories/ingest \\
  -H "Authorization: Bearer $LOOB_MEMORY_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"content":"Prefers tools returned on Sundays","source":"my-agent"}'`}</pre>
          <p>
            Query with <code>POST /api/memories/query</code> using the same header.
            Existing <code>LOOB_INGEST_KEY</code> setups keep working — paste the token there.
          </p>
        </details>
      </div>
    </div>,
    document.body
  );
}
