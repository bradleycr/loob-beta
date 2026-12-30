'use client';

// The offer that turns a chat into a hosted event.
//
// When the companion hears "I want to have a birthday party, I need a speaker
// stack and a cake", this card shows up under the reply. One tap lines it up:
// it looks at the Loobrary, starts a conversation with the owner of each thing
// it found, and sends one green-light email. Editing opens the same form the
// Profile uses, pre-filled.

import React, { useMemo, useState } from 'react';
import { NEED_BY_ID, matchingResources } from '@/lib/motifs';
import { eventDraftLabels, type EventDraft } from '@/lib/eventDraft';
import { rememberHostEvent } from './HostEvent';
import './ChatEventCard.css';

interface Proposal {
  needId: string;
  needName: string;
  negotiationId: string;
  resourceId: string;
  resourceTitle: string;
  lenderName: string;
  status: string;
}

interface Unmatched {
  needId: string;
  needName: string;
  reason: string;
}

interface LineUpResult {
  proposals: Proposal[];
  unmatched: Unmatched[];
  emailed: boolean;
}

export interface ChatEventCardProps {
  draft: EventDraft;
  companionName: string;
  ownerId?: string | null;
  displayName?: string | null;
  companionId?: string | null;
  onEdit: (draft: EventDraft) => void;
  onDismiss?: () => void;
  /** Called once the lineup request succeeded, so this reply stops offering it. */
  onHandled?: () => void;
}

type Phase = 'offer' | 'working' | 'done';

export default function ChatEventCard({
  draft,
  companionName,
  ownerId,
  displayName,
  companionId,
  onEdit,
  onDismiss,
  onHandled,
}: ChatEventCardProps) {
  const [phase, setPhase] = useState<Phase>('offer');
  const [result, setResult] = useState<LineUpResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const labels = useMemo(() => eventDraftLabels(draft), [draft]);

  const lineItUp = async () => {
    if (phase === 'working') return;
    setPhase('working');
    setError('');
    try {
      let shelf: any[] = [];
      try {
        const shelfRes = await fetch('/api/loobrary/resources?limit=200');
        const shelfData = shelfRes.ok ? await shelfRes.json().catch(() => null) : null;
        if (shelfData && Array.isArray(shelfData.resources)) shelf = shelfData.resources;
      } catch {
        shelf = [];
      }

      const needsPayload = [
        ...draft.needIds.map((id) => {
          const need = NEED_BY_ID[id];
          const matches = need ? matchingResources(need, shelf) : [];
          const available = matches.find((resource) => resource.id && resource.availability !== 'unavailable');
          return {
            id,
            name: need?.name || id,
            resourceId: available?.id || null,
          };
        }),
        ...draft.customNeeds.map((name, index) => ({
          id: `custom-${index}`,
          name,
          resourceId: null,
        })),
      ];

      const res = await fetch('/api/loobrary/host-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          eventName: draft.name,
          ownerId,
          name: displayName || companionName || 'Loob host',
          companionId: companionId || undefined,
          needs: needsPayload,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error?.message || data?.message || 'Could not line that up. Try again.');
      }
      const next: LineUpResult = {
        proposals: Array.isArray(data.proposals) ? data.proposals : [],
        unmatched: Array.isArray(data.unmatched) ? data.unmatched : [],
        emailed: Boolean(data.emailed),
      };
      setResult(next);
      setPhase('done');
      rememberHostEvent({ name: draft.name, needIds: draft.needIds, customNeeds: draft.customNeeds });
      onHandled?.();
    } catch (err: any) {
      setError(err?.message || 'Could not line that up. Try again.');
      setPhase('offer');
    }
  };

  const openDeals = () => {
    const firstId = result?.proposals[0]?.negotiationId;
    window.dispatchEvent(new CustomEvent('loob:navigate', { detail: 'Loobrary' }));
    if (firstId) {
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('loob:open-negotiation', { detail: firstId }));
      }, 320);
    }
  };

  if (phase === 'done' && result) {
    const found = result.proposals.length;
    const missed = result.unmatched.length;
    return (
      <article className="chat-event-card" data-testid="chat-event-card" aria-live="polite">
        <div className="chat-event-head">
          <span className="chat-event-eyebrow">{draft.name}</span>
        </div>
        <p className="chat-event-lede">
          {found > 0
            ? `${companionName} found ${found} ${found === 1 ? 'thing' : 'things'} for ${draft.name} and started the conversation${found === 1 ? '' : 's'}.`
            : `${companionName} looked through the Loobrary for ${draft.name} but nothing matches yet.`}
        </p>
        {found > 0 && (
          <ul className="chat-event-found">
            {result.proposals.slice(0, 4).map((proposal) => (
              <li key={proposal.negotiationId || `${proposal.needId}-${proposal.resourceId}`}>
                <span className="chat-event-found-title">{proposal.resourceTitle}</span>
                <span className="chat-event-found-meta">
                  {proposal.lenderName} · for {proposal.needName}
                </span>
              </li>
            ))}
          </ul>
        )}
        {missed > 0 && (
          <p className="chat-event-missed">
            Still looking for: {result.unmatched.map((item) => item.needName).join(', ')}.
          </p>
        )}
        {result.emailed && (
          <p className="chat-event-meta">{companionName} emailed you the deals to green-light.</p>
        )}
        <div className="chat-event-actions">
          {found > 0 && (
            <button type="button" className="chat-event-primary" onClick={openDeals}>
              Open proposed deals <span aria-hidden="true">→</span>
            </button>
          )}
          <button
            type="button"
            className="chat-event-ghost"
            onClick={() => onEdit(draft)}
          >
            Edit the event
          </button>
        </div>
      </article>
    );
  }

  return (
    <article className="chat-event-card" data-testid="chat-event-card" aria-live="polite">
      <div className="chat-event-head">
        <span className="chat-event-eyebrow">
          {draft.confidence === 'high' ? `${companionName} can set this up` : 'Sounds like an event?'}
        </span>
        {onDismiss && phase === 'offer' && (
          <button
            type="button"
            className="chat-event-dismiss"
            aria-label="Dismiss"
            onClick={onDismiss}
          >
            ×
          </button>
        )}
      </div>
      <h4 className="chat-event-title">{draft.name}</h4>
      <ul className="chat-event-chips">
        {labels.map((label) => (
          <li key={label}>{label}</li>
        ))}
      </ul>
      {phase === 'working' ? (
        <p className="chat-event-working" role="status">
          {companionName} is checking the Loobrary and talking to owners
          <span className="chat-event-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </p>
      ) : (
        <>
          <p className="chat-event-note">
            {companionName} can look through the Loobrary for these, start a conversation with each
            owner, and email you the deals to green-light.
          </p>
          {error && (
            <p className="chat-event-error" role="alert">
              {error}
            </p>
          )}
          <div className="chat-event-actions">
            <button type="button" className="chat-event-primary" onClick={lineItUp}>
              Line it up
            </button>
            <button type="button" className="chat-event-ghost" onClick={() => onEdit(draft)}>
              Edit in the form
            </button>
          </div>
        </>
      )}
    </article>
  );
}
