'use client';

// "While you were away" — the moment you open Loob and find out what your
// companion got up to. One card, the few real things that moved (deals it
// talked through that wait on your yes, loans to confirm, items to thank
// people for, things it found for what you asked for), each with one thing to
// do. Quiet when nothing happened: the server sends no items, nothing shows.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGlobalState } from './GlobalStateContext';
import { getCompanionById } from '@/lib/companions';
import { CompanionIcon } from './CompanionIcon';
import './WhileYouWereAway.css';

export const AWAY_SEEN_KEY = 'loob.away.seenAt';
/** Items older than this never re-surface on a first-ever visit. */
const FIRST_VISIT_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

type AwayAction =
  | { type: 'confirm_negotiation'; negotiationId: string; agentId: string }
  | { type: 'decline_negotiation'; negotiationId: string; agentId: string }
  | { type: 'open_negotiation'; negotiationId: string }
  | { type: 'loan_transition'; loanId: string; transition: 'accept' | 'return' | 'receipt'; agentId: string }
  | { type: 'vouch'; loanId: string; toAgentId: string; agentId: string }
  | { type: 'navigate'; view: 'Chat' | 'Loobrary' };

interface AwayItem {
  id: string;
  kind: 'negotiation' | 'loan' | 'vouch' | 'match';
  at: string;
  title: string;
  body: string;
  meta?: string;
  primary?: { label: string; action: AwayAction };
  secondary?: { label: string; action: AwayAction };
}

interface AwayDigestResponse {
  agent: { id: string; name: string } | null;
  companionId: string | null;
  items: AwayItem[];
  generatedAt: string;
  signedIn?: boolean;
}

interface WhileYouWereAwayProps {
  onNavigate?: (view: string) => void;
}

function readSeenAt(): number | null {
  try {
    const raw = window.localStorage.getItem(AWAY_SEEN_KEY);
    if (!raw) return null;
    const n = Date.parse(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function writeSeenAt(ms: number) {
  try {
    window.localStorage.setItem(AWAY_SEEN_KEY, new Date(ms).toISOString());
  } catch {
    /* the card still closes for this session */
  }
}

function msOf(iso: string | undefined | null): number {
  if (!iso) return 0;
  const n = Date.parse(iso);
  return Number.isFinite(n) ? n : 0;
}

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; data: any }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, data };
}

export default function WhileYouWereAway({ onNavigate }: WhileYouWereAwayProps) {
  const { activeCompanion = null, isAnonymous } = useGlobalState() as any;
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AwayItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [doneIds, setDoneIds] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [companionName, setCompanionName] = useState<string>('Your companion');
  const panelRef = useRef<HTMLDivElement>(null);
  const checkedRef = useRef(false);

  const companionId = typeof activeCompanion === 'string' ? activeCompanion : activeCompanion?.id || null;
  const companion = companionId ? getCompanionById(companionId) : null;
  const displayName = companionName || companion?.name || 'Your companion';

  useEffect(() => {
    if (checkedRef.current || isAnonymous) return;
    if (!companionId) return; // wait until we know who is walking with them
    checkedRef.current = true;
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch('/api/companion/digest', { credentials: 'include' });
        if (!res.ok) return;
        const data: AwayDigestResponse | null = await res.json().catch(() => null);
        if (!data || !Array.isArray(data.items) || cancelled) return;
        const seenAt = readSeenAt();
        const cutoff = seenAt !== null ? seenAt : Date.now() - FIRST_VISIT_DAYS * DAY_MS;
        const fresh = data.items.filter((item) => msOf(item.at) > cutoff);
        if (fresh.length === 0) return;
        setItems(fresh);
        if (companion?.name) setCompanionName(companion.name);
        writeSeenAt(Date.now());
        setOpen(true);
        window.setTimeout(() => panelRef.current?.focus(), 60);
      } catch {
        /* no digest today: the app stays as it was */
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companionId, isAnonymous]);

  const close = useCallback(() => {
    setOpen(false);
    setError(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  const remaining = items.filter((item) => !doneIds[item.id]);

  const act = useCallback(
    async (item: AwayItem, action: AwayAction) => {
      setError(null);
      if (action.type === 'navigate') {
        close();
        onNavigate?.(action.view);
        return;
      }
      if (action.type === 'open_negotiation') {
        close();
        onNavigate?.('Loobrary');
        const id = action.negotiationId;
        window.setTimeout(() => {
          window.dispatchEvent(new CustomEvent('loob:open-negotiation', { detail: id }));
        }, 320);
        return;
      }

      setBusyId(item.id);
      try {
        if (action.type === 'confirm_negotiation') {
          const { ok, data } = await postJson(
            `/api/loobrary/negotiations/${encodeURIComponent(action.negotiationId)}/confirm`,
            { agentId: action.agentId }
          );
          if (!ok) throw new Error(data?.error || 'Could not confirm that one.');
          setDoneIds((prev) => ({
            ...prev,
            [item.id]:
              data?.negotiation?.status === 'confirmed'
                ? 'Confirmed. It is on.'
                : 'Confirmed. Waiting on the other side.',
          }));
        } else if (action.type === 'decline_negotiation') {
          const { ok, data } = await postJson(
            `/api/loobrary/negotiations/${encodeURIComponent(action.negotiationId)}/decline`,
            { agentId: action.agentId }
          );
          if (!ok) throw new Error(data?.error || 'Could not decline that one.');
          setDoneIds((prev) => ({ ...prev, [item.id]: 'Declined. I let them know.' }));
        } else if (action.type === 'loan_transition') {
          const { ok, data } = await postJson(
            `/api/loobrary/loans/${encodeURIComponent(action.loanId)}/transition`,
            { action: action.transition, actorAgentId: action.agentId }
          );
          if (!ok) throw new Error(data?.error || 'Could not update that loan.');
          setDoneIds((prev) => ({
            ...prev,
            [item.id]:
              action.transition === 'accept'
                ? 'Accepted. I’ll set the handover.'
                : action.transition === 'receipt'
                  ? 'Marked back home. Loan complete.'
                  : 'Done.',
          }));
        } else if (action.type === 'vouch') {
          const { ok, data } = await postJson('/api/loobrary/vouch', {
            fromAgentId: action.agentId,
            toAgentId: action.toAgentId,
            loanId: action.loanId,
          });
          if (!ok) throw new Error(data?.error || 'Could not send that vouch.');
          setDoneIds((prev) => ({ ...prev, [item.id]: 'Vouched. Thank you sent.' }));
        }
      } catch (err: any) {
        setError(err?.message || 'Something got in the way. Try again in a moment.');
      } finally {
        setBusyId(null);
      }
    },
    [close, onNavigate]
  );

  // Once every item is handled, the card bows out on its own.
  useEffect(() => {
    if (!open || items.length === 0) return;
    if (remaining.length > 0) return;
    const timer = window.setTimeout(() => setOpen(false), 1200);
    return () => window.clearTimeout(timer);
  }, [open, items.length, remaining.length]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="away-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={panelRef}
        className="away-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="away-title"
        tabIndex={-1}
        data-testid="away-card"
      >
        <header className="away-head">
          <span className="away-avatar" aria-hidden="true">
            <CompanionIcon icon={companion?.icon} name={companion?.name || displayName} className="away-avatar-icon" />
          </span>
          <div className="away-head-copy">
            <p className="away-eyebrow">While you were away</p>
            <h2 id="away-title" className="away-title">
              {displayName} kept going.
            </h2>
          </div>
          <button
            type="button"
            className="away-close"
            onClick={close}
            aria-label="Close"
            data-testid="away-close"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
          </button>
        </header>

        <div className="away-list">
          {items.map((item) => {
            const done = doneIds[item.id];
            return (
              <article
                key={item.id}
                className={`away-item${done ? ' is-done' : ''}`}
                data-testid="away-item"
                data-kind={item.kind}
              >
                <div className="away-item-copy">
                  <h3 className="away-item-title">{item.title}</h3>
                  <p className="away-item-body">{done || item.body}</p>
                  {!done && item.meta ? <p className="away-item-meta">{item.meta}</p> : null}
                </div>
                {!done && (item.primary || item.secondary) ? (
                  <div className="away-item-actions">
                    {item.primary ? (
                      <button
                        type="button"
                        className="away-btn away-btn--primary"
                        onClick={() => void act(item, item.primary!.action)}
                        disabled={busyId === item.id}
                        data-testid="away-primary"
                      >
                        {busyId === item.id ? 'One sec…' : item.primary.label}
                      </button>
                    ) : null}
                    {item.secondary ? (
                      <button
                        type="button"
                        className="away-btn away-btn--ghost"
                        onClick={() => void act(item, item.secondary!.action)}
                        disabled={busyId === item.id}
                        data-testid="away-secondary"
                      >
                        {item.secondary.label}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>

        {error ? (
          <p className="away-error" role="alert" data-testid="away-error">
            {error}
          </p>
        ) : null}

        <footer className="away-foot">
          <button type="button" className="away-done" onClick={close} data-testid="away-dismiss">
            {remaining.length === 0 ? 'Nice.' : 'That’s everything for now'}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}
