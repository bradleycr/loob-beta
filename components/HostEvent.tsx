'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  EVENT_NEEDS,
  NEED_BY_ID,
  matchingResources,
  type NeedResourceLike,
} from '@/lib/motifs';
import './HostEvent.css';

export const HOST_EVENTS_STORAGE_KEY = 'loob.hostEvents.v1';

export interface SavedHostEvent {
  id: string;
  name: string;
  needIds: string[];
  customNeeds: string[];
  createdAt: string;
  status: 'sourcing';
}

export function readSavedHostEvents(): SavedHostEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HOST_EVENTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.name) : [];
  } catch {
    return [];
  }
}

export function rememberHostEvent(event: Omit<SavedHostEvent, 'id' | 'createdAt' | 'status'>): SavedHostEvent {
  const saved: SavedHostEvent = {
    ...event,
    id: `event-${Date.now()}`,
    createdAt: new Date().toISOString(),
    status: 'sourcing',
  };
  try {
    const existing = readSavedHostEvents();
    window.localStorage.setItem(
      HOST_EVENTS_STORAGE_KEY,
      JSON.stringify([saved, ...existing].slice(0, 8))
    );
  } catch {
    /* local history is a nice-to-have; sending the prompt still works */
  }
  return saved;
}

interface HostEventProposal {
  needId: string;
  needName: string;
  negotiationId: string;
  resourceId: string;
  resourceTitle: string;
  lenderName: string;
  status: string;
  terms?: { cost?: string; pickup?: string; returnBy?: string; notes?: string };
}

interface HostEventUnmatched {
  needId: string;
  needName: string;
  reason: string;
}

interface HostEventResult {
  proposals: HostEventProposal[];
  unmatched: HostEventUnmatched[];
  emailed: boolean;
}

interface HostEventModalProps {
  open: boolean;
  onClose: () => void;
  companionName?: string;
  ownerId?: string;
  displayName?: string;
  companionId?: string;
  onLaunched?: (event: SavedHostEvent) => void;
  /** Prefill from the chat: a draft the companion heard while the person talked. */
  initialName?: string;
  initialNeedIds?: string[];
  initialCustomNeeds?: string[];
}

function fallbackOwnerId(): string {
  try {
    const existing = window.localStorage.getItem('loobrary_owner_id');
    if (existing) return existing;
    const id =
      'local:' +
      (typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2));
    window.localStorage.setItem('loobrary_owner_id', id);
    return id;
  } catch {
    return 'local:anonymous';
  }
}

export default function HostEventModal({
  open,
  onClose,
  companionName,
  ownerId,
  displayName,
  companionId,
  onLaunched,
  initialName,
  initialNeedIds,
  initialCustomNeeds,
}: HostEventModalProps) {
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [customNeeds, setCustomNeeds] = useState<string[]>([]);
  const [customInput, setCustomInput] = useState('');
  const [customError, setCustomError] = useState('');
  const [shelf, setShelf] = useState<NeedResourceLike[]>([]);
  const [shelfChecked, setShelfChecked] = useState(false);
  const [phase, setPhase] = useState<'plan' | 'sourcing' | 'done'>('plan');
  const [result, setResult] = useState<HostEventResult | null>(null);
  const [sendError, setSendError] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const seedNeeds = (initialNeedIds ?? []).filter((id) => Boolean(NEED_BY_ID[id]));
    const seedCustom = (initialCustomNeeds ?? [])
      .map((item) => item.trim())
      .filter(
        (item) =>
          item.length > 0 &&
          !EVENT_NEEDS.some((need) => need.name.toLowerCase() === item.toLowerCase())
      )
      .slice(0, 6);
    setName(initialName ?? '');
    setSelected(seedNeeds);
    setCustomNeeds(seedCustom);
    setCustomInput('');
    setCustomError('');
    setShelf([]);
    setShelfChecked(false);
    setPhase('plan');
    setResult(null);
    setSendError('');
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => nameRef.current?.focus(), 80);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
    // Prefill is read once per open; prop changes mid-form must not reset it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch('/api/loobrary/resources?limit=200')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && Array.isArray(data.resources)) setShelf(data.resources);
        setShelfChecked(true);
      })
      .catch(() => {
        if (!cancelled) setShelfChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const shelfCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!shelfChecked || shelf.length === 0) return counts;
    for (const need of EVENT_NEEDS) {
      counts[need.id] = matchingResources(need, shelf).length;
    }
    return counts;
  }, [shelf, shelfChecked]);

  const totalNeeds = selected.length + customNeeds.length;
  const trimmedName = name.trim();
  const canSend = trimmedName.length > 0 && totalNeeds > 0;

  const toggleNeed = (id: string) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  const addCustomNeed = () => {
    const value = customInput.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!value) return;
    const key = value.toLowerCase();
    const duplicatesBuiltIn = EVENT_NEEDS.some((need) => need.name.toLowerCase() === key);
    const duplicatesCustom = customNeeds.some((need) => need.toLowerCase() === key);
    if (duplicatesBuiltIn) {
      setCustomError('That need is already in the list above.');
      return;
    }
    if (duplicatesCustom) {
      setCustomError('You already added that one.');
      return;
    }
    if (customNeeds.length >= 8) {
      setCustomError('Up to 8 extra needs — keep it focused.');
      return;
    }
    setCustomNeeds((current) => [...current, value]);
    setCustomInput('');
    setCustomError('');
  };

  const removeCustomNeed = (value: string) => {
    setCustomNeeds((current) => current.filter((item) => item !== value));
  };

  const handleSend = async () => {
    if (!canSend || phase === 'sourcing') return;
    setPhase('sourcing');
    setSendError('');
    const needsPayload = [
      ...selected.map((id) => {
        const need = NEED_BY_ID[id];
        const matches = need ? matchingResources(need, shelf) : [];
        const available = matches.find(
          (resource) => resource.id && resource.availability !== 'unavailable'
        );
        return {
          id,
          name: need?.name || id,
          resourceId: available?.id || null,
        };
      }),
      ...customNeeds.map((name, index) => ({
        id: `custom-${index}`,
        name,
        resourceId: null,
      })),
    ];

    try {
      const response = await fetch('/api/loobrary/host-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventName: trimmedName,
          ownerId: ownerId || fallbackOwnerId(),
          name: displayName || companionName || 'Loob host',
          companionId: companionId || undefined,
          needs: needsPayload,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        throw new Error(
          data?.error?.message || data?.message || 'Could not send your host brief. Try again.'
        );
      }
      const nextResult: HostEventResult = {
        proposals: Array.isArray(data.proposals) ? data.proposals : [],
        unmatched: Array.isArray(data.unmatched) ? data.unmatched : [],
        emailed: Boolean(data.emailed),
      };
      setResult(nextResult);
      setPhase('done');
      const saved = rememberHostEvent({
        name: trimmedName,
        needIds: selected,
        customNeeds,
      });
      onLaunched?.(saved);
    } catch (error: any) {
      setSendError(error?.message || 'Could not send your host brief. Try again.');
      setPhase('plan');
    }
  };

  const openProposedDeals = () => {
    const firstId = result?.proposals[0]?.negotiationId;
    onClose();
    window.dispatchEvent(new CustomEvent('loob:navigate', { detail: 'Loobrary' }));
    if (firstId) {
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('loob:open-negotiation', { detail: firstId }));
      }, 320);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const selectedLabels = [
    ...selected.map((id) => NEED_BY_ID[id]?.name).filter(Boolean),
    ...customNeeds,
  ];

  return createPortal(
    <div
      className="host-event-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="host-event-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="host-event-title"
      >
        <header className="host-event-head">
          <div className="host-event-head-copy">
            <p className="host-event-eyebrow">Bespoke · Host an event</p>
            <h2 id="host-event-title" className="host-event-title">
              {phase === 'sourcing'
                ? 'Sourcing your event…'
                : phase === 'done'
                  ? 'Sourcing started.'
                  : 'What do you need for your event?'}
            </h2>
            <p className="host-event-sub">
              {phase === 'sourcing'
                ? `Matching your needs to real listings and opening conversations with owners’ agents.`
                : phase === 'done'
                  ? `${
                      companionName || 'Your agent'
                    } opened agent-to-agent conversations and grouped everything into one update.`
                  : `Pick the pieces. ${
                      companionName || 'Your companion'
                    } will find real versions, negotiate with other people's agents, and email you only when a decision needs your green light.`}
            </p>
          </div>
          <button
            type="button"
            className="host-event-close"
            onClick={onClose}
            aria-label="Close host an event"
            disabled={phase === 'sourcing'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        {phase === 'sourcing' ? (
          <div className="host-event-body host-event-body--center">
            <div className="host-event-sourcing" role="status" aria-live="polite">
              <span className="host-event-spinner" aria-hidden="true" />
              <h3>Out talking to other agents…</h3>
              <p>
                Checking the shelf, opening negotiations and writing one batched green-light email.
                This can take a few seconds.
              </p>
            </div>
          </div>
        ) : phase === 'done' && result ? (
          <>
            <div className="host-event-body">
              <div className="host-event-result">
                <div className="host-event-result-hero">
                  <span className="host-event-result-mark" aria-hidden="true">
                    ✦
                  </span>
                  <div>
                    <strong>
                      {result.proposals.length > 0
                        ? `${result.proposals.length} proposed deal${
                            result.proposals.length === 1 ? '' : 's'
                          } awaiting your green light`
                        : 'No listings matched on the shelf yet'}
                    </strong>
                    <p>
                      {result.emailed
                        ? 'One batched email is on its way with the shortlist and what needs your OK.'
                        : 'Email is not configured here, so the proposed deals are waiting for you in the Loobrary.'}{' '}
                      Deals only take effect when both sides confirm.
                    </p>
                  </div>
                </div>

                {result.proposals.length > 0 ? (
                  <ul className="host-event-proposals">
                    {result.proposals.map((proposal) => (
                      <li key={proposal.negotiationId} className="host-event-proposal">
                        <div className="host-event-proposal-top">
                          <span className="host-event-proposal-need">{proposal.needName}</span>
                          <span className="host-event-proposal-status">Your green light</span>
                        </div>
                        <strong className="host-event-proposal-title">
                          {proposal.resourceTitle}
                        </strong>
                        <span className="host-event-proposal-meta">
                          {proposal.lenderName}’s agent · proposed terms ready
                          {proposal.terms?.cost ? ` · ${proposal.terms.cost}` : ''}
                          {proposal.terms?.pickup ? ` · pickup ${proposal.terms.pickup}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {result.unmatched.length > 0 ? (
                  <div className="host-event-unmatched">
                    <h3>Still needed</h3>
                    <p>
                      No shelf listing matched these yet. Share one, or invite someone who has one —
                      your agent can only negotiate what people have listed.
                    </p>
                    <div className="host-event-unmatched-chips">
                      {result.unmatched.map((item, index) => (
                        <span key={`${item.needId}-${index}`}>{item.needName}</span>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="host-event-trust">
                  <span className="host-event-trust-mark" aria-hidden="true">
                    ◎
                  </span>
                  <p>
                    Trust gates still apply. If a venue or object needs your visit, proximity, or a
                    QR scan at a Loobricate, your agent flags it rather than bypassing it.
                  </p>
                </div>
              </div>
            </div>

            <footer className="host-event-foot host-event-foot--result">
              <div className="host-event-summary">
                <span className="host-event-summary-label">{trimmedName || 'Your event'}</span>
                <span className="host-event-summary-list">
                  {result.proposals.length} proposed · {result.unmatched.length} still needed
                </span>
              </div>
              <div className="host-event-result-actions">
                {result.proposals.length > 0 ? (
                  <button
                    type="button"
                    className="host-event-secondary"
                    onClick={openProposedDeals}
                  >
                    Open proposed deals <span aria-hidden="true">→</span>
                  </button>
                ) : null}
                <button type="button" className="host-event-send" onClick={onClose}>
                  Done
                </button>
              </div>
            </footer>
          </>
        ) : (
          <>
            <div className="host-event-body">
              <div className="host-event-step">
                <span className="host-event-step-num">01</span>
                <div className="host-event-step-copy">
                  <label htmlFor="host-event-name" className="host-event-label">
                    Name your event
                  </label>
                  <input
                    ref={nameRef}
                    id="host-event-name"
                    className="host-event-name"
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value.slice(0, 80))}
                    placeholder="e.g. Midsummer courtyard party"
                    autoComplete="off"
                  />
                </div>
              </div>

              <div className="host-event-step">
                <span className="host-event-step-num">02</span>
                <div className="host-event-step-copy">
                  <div className="host-event-step-head">
                    <span className="host-event-label" id="host-event-needs-label">
                      Pick what you need
                    </span>
                    <span className="host-event-count" aria-live="polite">
                      {totalNeeds} picked
                    </span>
                  </div>
                  <div
                    className="host-event-grid"
                    role="group"
                    aria-labelledby="host-event-needs-label"
                  >
                    {EVENT_NEEDS.map((need) => {
                      const isPicked = selected.includes(need.id);
                      const count = shelfCounts[need.id] || 0;
                      return (
                        <button
                          key={need.id}
                          type="button"
                          className={`host-event-need${isPicked ? ' is-picked' : ''}`}
                          aria-pressed={isPicked}
                          onClick={() => toggleNeed(need.id)}
                          title={need.blurb}
                        >
                          <span className="host-event-need-art">
                            <img
                              src={need.image}
                              alt=""
                              width={64}
                              height={64}
                              draggable={false}
                              loading="lazy"
                            />
                            {isPicked ? (
                              <span className="host-event-check" aria-hidden="true">
                                <svg
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="3"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="m5 12 5 5L20 7" />
                                </svg>
                              </span>
                            ) : null}
                          </span>
                          <span className="host-event-need-name">{need.name}</span>
                          <span className="host-event-need-meta">
                            {need.kind}
                            {count > 0 ? (
                              <span className="host-event-shelf-dot"> · {count} on shelf</span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}

                    {customNeeds.map((custom) => (
                      <div
                        key={custom}
                        className="host-event-need host-event-need--custom is-picked"
                      >
                        <span className="host-event-need-art">
                          <span className="host-event-custom-glyph" aria-hidden="true">
                            ✦
                          </span>
                          <button
                            type="button"
                            className="host-event-check host-event-remove"
                            onClick={() => removeCustomNeed(custom)}
                            aria-label={`Remove ${custom}`}
                          >
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                            >
                              <path d="m6 6 12 12M18 6 6 18" />
                            </svg>
                          </button>
                        </span>
                        <span className="host-event-need-name">{custom}</span>
                        <span className="host-event-need-meta">Added by you</span>
                      </div>
                    ))}
                  </div>

                  <div className="host-event-add-row">
                    <input
                      className="host-event-add-input"
                      type="text"
                      value={customInput}
                      onChange={(event) => {
                        setCustomInput(event.target.value.slice(0, 60));
                        if (customError) setCustomError('');
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          addCustomNeed();
                        }
                      }}
                      placeholder="Add your own — e.g. cloakroom, cake, shuttle"
                      aria-label="Add your own need"
                    />
                    <button
                      type="button"
                      className="host-event-add-btn"
                      onClick={addCustomNeed}
                      disabled={!customInput.trim()}
                    >
                      Add
                    </button>
                  </div>
                  {customError ? <p className="host-event-error">{customError}</p> : null}
                </div>
              </div>

              <div className="host-event-trust">
                <span className="host-event-trust-mark" aria-hidden="true">
                  ◎
                </span>
                <p>
                  Some places are trust-gated: your companion will flag when a venue or object needs
                  your visit, proximity, or a QR scan at a Loobricate. It won&apos;t bypass that for
                  you.
                </p>
              </div>
              {sendError ? (
                <p className="host-event-error host-event-error--send" role="alert">
                  {sendError}
                </p>
              ) : null}
            </div>

            <footer className="host-event-foot">
              <div className="host-event-summary">
                {selectedLabels.length > 0 ? (
                  <>
                    <span className="host-event-summary-label">
                      {trimmedName ? trimmedName : 'Your event'}
                    </span>
                    <span className="host-event-summary-list">
                      {selectedLabels.slice(0, 4).join(' · ')}
                      {selectedLabels.length > 4 ? ` +${selectedLabels.length - 4}` : ''}
                    </span>
                  </>
                ) : (
                  <span className="host-event-summary-list">
                    Pick at least one need to brief {companionName || 'your companion'}.
                  </span>
                )}
              </div>
              <button
                type="button"
                className="host-event-send"
                onClick={handleSend}
                disabled={!canSend}
              >
                Send {companionName || 'companion'} to source &amp; negotiate
                <span aria-hidden="true">→</span>
              </button>
            </footer>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
