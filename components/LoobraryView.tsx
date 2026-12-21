'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FaBoxOpen,
  FaDoorOpen,
  FaLightbulb,
  FaTools,
  FaSearch,
  FaPlus,
  FaTimes,
  FaCheck,
  FaHandshake,
  FaComments,
} from 'react-icons/fa';
import { useGlobalState } from './GlobalStateContext';
import Link from 'next/link';
import './LoobraryView.css';

// ---------------------------------------------------------------------------
// API types (kept local so the client bundle never pulls in the server engine)
// ---------------------------------------------------------------------------

type ResourceKind = 'item' | 'space' | 'skill' | 'service';
type LoanStatus =
  | 'requested'
  | 'accepted'
  | 'active'
  | 'returned_pending'
  | 'completed'
  | 'declined'
  | 'cancelled';
type LoanAction = 'accept' | 'decline' | 'handover' | 'return' | 'receipt' | 'cancel';

interface AgentLite {
  id: string;
  kind: string;
  ownerId: string;
  name: string;
  description?: string;
  communityId?: string;
}

interface ResourceLite {
  id: string;
  kind: ResourceKind;
  title: string;
  description: string;
  category?: string;
  tags: string[];
  communityId?: string;
  ownerAgentId: string;
  owner?: AgentLite;
  location?: { label?: string };
  photos?: string[];
  availability?: 'available' | 'on_request' | 'unavailable';
  lendingTerms?: { free?: boolean; deposit?: number; currency?: string; notes?: string };
  createdAt: string;
}

interface LoanLite {
  id: string;
  resourceId: string;
  resourceTitle?: string;
  resourceKind?: ResourceKind;
  lenderAgentId: string;
  borrowerAgentId: string;
  status: LoanStatus;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

type NegotiationStatus = 'negotiating' | 'awaiting_confirmation' | 'confirmed' | 'declined' | 'cancelled';
type NegotiationParty = 'borrower' | 'lender';

interface NegotiationTermsLite {
  pickup: string;
  returnBy: string;
  cost: string;
  exchange?: string;
  notes?: string;
}

interface NegotiationMessageLite {
  id: string;
  at: string;
  senderRole: NegotiationParty;
  senderAgentId: string;
  text: string;
}

interface NegotiationLite {
  id: string;
  loanId: string;
  resourceId: string;
  resourceTitle: string;
  resourceKind: ResourceKind;
  borrowerAgentId: string;
  lenderAgentId: string;
  borrowerName: string;
  lenderName: string;
  status: NegotiationStatus;
  terms: NegotiationTermsLite;
  messages: NegotiationMessageLite[];
  borrowerConfirmed: boolean;
  lenderConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string;
  declinedAt?: string;
}

const CHAT_STATUS_LABEL: Record<NegotiationStatus, string> = {
  negotiating: 'Agents talking…',
  awaiting_confirmation: 'Needs confirmation',
  confirmed: 'Deal confirmed',
  declined: 'Declined',
  cancelled: 'Cancelled',
};

interface TrustLite {
  xp: number;
  level: {
    level: number;
    title: string;
    progress: number;
    xpToNext: number | null;
    nextTitle: string | null;
  };
  totals: {
    loansGiven: number;
    loansTaken: number;
    completedLoans: number;
    distinctCounterparties: number;
    vouchesReceived: number;
  };
}

const KIND_META: Record<ResourceKind, { label: string; plural: string; Icon: React.ComponentType<{ className?: string }> }> = {
  item: { label: 'Item', plural: 'Items', Icon: FaBoxOpen },
  space: { label: 'Space', plural: 'Spaces', Icon: FaDoorOpen },
  skill: { label: 'Skill', plural: 'Skills', Icon: FaLightbulb },
  service: { label: 'Service', plural: 'Services', Icon: FaTools },
};

const KIND_ORDER: ResourceKind[] = ['item', 'space', 'skill', 'service'];

const STATUS_LABEL: Record<LoanStatus, string> = {
  requested: 'Requested',
  accepted: 'Accepted',
  active: 'On loan',
  returned_pending: 'Returned, awaiting receipt',
  completed: 'Completed',
  declined: 'Declined',
  cancelled: 'Cancelled',
};

const AVAILABILITY_LABEL: Record<string, string> = {
  available: 'Available',
  on_request: 'On request',
  unavailable: 'Unavailable',
};

const API = '/api/loobrary';

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const s = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function termsLine(res: ResourceLite): string | null {
  const t = res.lendingTerms;
  if (!t) return null;
  if (t.free) return t.notes ? `Free · ${t.notes}` : 'Free to borrow';
  if (t.deposit && t.deposit > 0) {
    const cur = t.currency || '€';
    return `Deposit ${cur}${t.deposit}${t.notes ? ` · ${t.notes}` : ''}`;
  }
  return t.notes || null;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type Tab = 'browse' | 'loans' | 'mine';

export const LoobraryView: React.FC = () => {
  const gs = useGlobalState();
  const userId = gs.userId || gs.user?.userId || '';
  const pseudonym = gs.displayName || gs.pseudonym || gs.user?.pseudonym || 'Loob explorer';
  const activeCompanion = gs.activeCompanion || gs.user?.activeCompanion || undefined;

  // Effective owner id: the signed-in user's id when present, otherwise a
  // stable per-browser id so visitors can still share and borrow locally.
  const [ownerId, setOwnerId] = useState('');
  useEffect(() => {
    if (userId) {
      setOwnerId(userId);
      return;
    }
    try {
      let id = localStorage.getItem('loobrary_owner_id');
      if (!id) {
        id =
          'local:' +
          (typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : Math.random().toString(36).slice(2));
        localStorage.setItem('loobrary_owner_id', id);
      }
      setOwnerId(id);
    } catch {
      setOwnerId('local:anonymous');
    }
  }, [userId]);

  const [resources, setResources] = useState<ResourceLite[]>([]);
  const [agents, setAgents] = useState<Record<string, AgentLite>>({});
  const [myAgent, setMyAgent] = useState<AgentLite | null>(null);
  const [trust, setTrust] = useState<TrustLite | null>(null);
  const [loans, setLoans] = useState<LoanLite[]>([]);
  const [negotiations, setNegotiations] = useState<NegotiationLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>('browse');
  const [kindFilter, setKindFilter] = useState<'all' | ResourceKind>('all');
  const [query, setQuery] = useState('');

  const [showShare, setShowShare] = useState(false);
  const [formKind, setFormKind] = useState<ResourceKind>('item');
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formTags, setFormTags] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formFree, setFormFree] = useState(true);
  const [formAvailability, setFormAvailability] = useState<'available' | 'on_request'>('available');
  const [formLocation, setFormLocation] = useState('');

  const [pendingAsk, setPendingAsk] = useState<ResourceLite | null>(null);
  const [chatOpen, setChatOpen] = useState<NegotiationLite | null>(null);

  const refresh = useCallback(
    async (agent: AgentLite | null) => {
      try {
        const [{ resources: res }, { agents: ag }] = await Promise.all([
          api<{ resources: ResourceLite[] }>('/resources?limit=200'),
          api<{ agents: AgentLite[] }>('/agents'),
        ]);
        setResources(res || []);
        const map: Record<string, AgentLite> = {};
        for (const a of ag || []) map[a.id] = a;
        setAgents(map);
        if (agent) {
          const [detail, loanRes, negRes] = await Promise.all([
            api<{ trust: TrustLite }>(`/agents/${agent.id}`),
            api<{ loans: LoanLite[] }>(`/loans?agentId=${agent.id}`),
            api<{ negotiations: NegotiationLite[] }>(`/negotiations?agentId=${agent.id}`),
          ]);
          setTrust(detail.trust || null);
          setLoans(loanRes.loans || []);
          setNegotiations(negRes.negotiations || []);
        }
      } catch (e: any) {
        setError(e?.message || 'Could not reach the Loobrary');
      }
    },
    []
  );

  // Boot: resolve (or mint) this user's agent, then load everything.
  useEffect(() => {
    if (!ownerId) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const { agents: ag } = await api<{ agents: AgentLite[] }>('/agents');
        let mine = (ag || []).find((a) => a.ownerId === ownerId) || null;
        if (!mine) {
          const created = await api<{ agent: AgentLite }>('/agents', {
            method: 'POST',
            body: JSON.stringify({
              ownerId,
              name: pseudonym,
              companionId: activeCompanion || undefined,
            }),
          });
          mine = created.agent;
        }
        if (cancelled) return;
        setMyAgent(mine);
        await refresh(mine);
        // Deep link from the "your agent needs a nod" email opens the chat.
        if (!cancelled) {
          let requestedId: string | null = null;
          try {
            requestedId = new URLSearchParams(window.location.search).get('negotiation');
          } catch {
            requestedId = null;
          }
          if (requestedId) {
            try {
              const { negotiation } = await api<{ negotiation: NegotiationLite }>(
                `/negotiations/${requestedId}`
              );
              if (!cancelled) {
                setChatOpen(negotiation);
                setTab('loans');
              }
            } catch {
              /* stale or foreign link — leave the normal shelf view */
            }
          }
        }
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Could not reach the Loobrary');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId]);

  // Auto-clear flash messages
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 4000);
    return () => clearTimeout(t);
  }, [flash]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resources.filter((r) => {
      if (kindFilter !== 'all' && r.kind !== kindFilter) return false;
      if (tab === 'mine' && myAgent && r.ownerAgentId !== myAgent.id) return false;
      if (q) {
        const hay = `${r.title} ${r.description} ${(r.tags || []).join(' ')} ${r.owner?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resources, kindFilter, query, tab, myAgent]);

  const myCount = useMemo(
    () => (myAgent ? resources.filter((r) => r.ownerAgentId === myAgent.id).length : 0),
    [resources, myAgent]
  );

  const openLoans = useMemo(
    () => loans.filter((l) => l.status !== 'completed' && l.status !== 'declined' && l.status !== 'cancelled'),
    [loans]
  );
  const closedLoans = useMemo(
    () => loans.filter((l) => l.status === 'completed' || l.status === 'declined' || l.status === 'cancelled'),
    [loans]
  );

  const agentName = (id: string) => agents[id]?.name || 'someone';

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  const submitShare = async () => {
    if (!myAgent) return;
    if (!formTitle.trim()) {
      setError('Give your resource a title first.');
      return;
    }
    try {
      setBusy('share');
      setError(null);
      const tags = formTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      await api('/resources', {
        method: 'POST',
        body: JSON.stringify({
          agentId: myAgent.id,
          kind: formKind,
          title: formTitle.trim(),
          description: formDesc.trim(),
          tags,
          availability: formAvailability,
          location: formLocation.trim() ? { label: formLocation.trim() } : undefined,
          lendingTerms: {
            free: formFree,
            notes: formNotes.trim() || undefined,
          },
        }),
      });
      setShowShare(false);
      setFormTitle('');
      setFormDesc('');
      setFormTags('');
      setFormNotes('');
      setFormLocation('');
      setFormFree(true);
      setFormKind('item');
      setFormAvailability('available');
      setFlash('Shared. It is on the shelf now.');
      await refresh(myAgent);
      setTab('browse');
    } catch (e: any) {
      setError(e?.message || 'Could not share that resource');
    } finally {
      setBusy(null);
    }
  };

  const startAsk = async (resource: ResourceLite) => {
    if (!myAgent || pendingAsk || busy === 'ask') return;
    setPendingAsk(resource);
    setError(null);
    try {
      setBusy('ask');
      const { negotiation } = await api<{ negotiation: NegotiationLite; loan: LoanLite }>(
        '/negotiations',
        {
          method: 'POST',
          body: JSON.stringify({
            resourceId: resource.id,
            borrowerAgentId: myAgent.id,
          }),
        }
      );
      setPendingAsk(null);
      setChatOpen(negotiation);
      setNegotiations((prev) => [negotiation, ...prev.filter((n) => n.id !== negotiation.id)]);
      setFlash(
        `Your Loob agent and ${resource.owner?.name || agentName(resource.ownerAgentId)}'s agent have a proposed deal.`
      );
      setTab('loans');
      await refresh(myAgent);
    } catch (e: any) {
      setError(e?.message || 'Could not start the agent chat');
      setPendingAsk(null);
    } finally {
      setBusy(null);
    }
  };

  const openChat = async (neg: NegotiationLite) => {
    setChatOpen(neg);
    try {
      const { negotiation } = await api<{ negotiation: NegotiationLite }>(`/negotiations/${neg.id}`);
      setChatOpen((current) => (current && current.id === negotiation.id ? negotiation : current));
    } catch {
      /* keep the cached transcript */
    }
  };

  const confirmDeal = async () => {
    if (!myAgent || !chatOpen) return;
    try {
      setBusy('chat:confirm');
      setError(null);
      const { negotiation } = await api<{ negotiation: NegotiationLite; loan: LoanLite }>(
        `/negotiations/${chatOpen.id}/confirm`,
        {
          method: 'POST',
          body: JSON.stringify({ agentId: myAgent.id }),
        }
      );
      setChatOpen(negotiation);
      setNegotiations((prev) => [negotiation, ...prev.filter((n) => n.id !== negotiation.id)]);
      setFlash(
        negotiation.status === 'confirmed'
          ? 'Deal confirmed — the loan is accepted.'
          : 'Confirmed on your side — waiting for the other person.'
      );
      await refresh(myAgent);
    } catch (e: any) {
      setError(e?.message || 'Could not confirm that deal');
    } finally {
      setBusy(null);
    }
  };

  const declineDeal = async () => {
    if (!myAgent || !chatOpen) return;
    try {
      setBusy('chat:decline');
      setError(null);
      const { negotiation } = await api<{ negotiation: NegotiationLite; loan: LoanLite }>(
        `/negotiations/${chatOpen.id}/decline`,
        {
          method: 'POST',
          body: JSON.stringify({ agentId: myAgent.id }),
        }
      );
      setChatOpen(negotiation);
      setNegotiations((prev) => [negotiation, ...prev.filter((n) => n.id !== negotiation.id)]);
      setFlash('Declined — the loan request was cancelled.');
      await refresh(myAgent);
    } catch (e: any) {
      setError(e?.message || 'Could not decline that deal');
    } finally {
      setBusy(null);
    }
  };

  const doTransition = async (loan: LoanLite, action: LoanAction) => {
    if (!myAgent) return;
    try {
      setBusy(`${loan.id}:${action}`);
      setError(null);
      await api(`/loans/${loan.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          actorAgentId: myAgent.id,
          proof: action === 'handover' ? { method: 'manual' } : undefined,
        }),
      });
      const done: Record<LoanAction, string> = {
        accept: 'Accepted — arrange the handover when ready.',
        decline: 'Declined.',
        handover: 'Handed over. The loan is live.',
        return: 'Marked as returned — the lender will confirm receipt.',
        receipt: 'Receipt confirmed. Trust earned.',
        cancel: 'Cancelled.',
      };
      setFlash(done[action]);
      await refresh(myAgent);
    } catch (e: any) {
      setError(e?.message || 'That action failed');
    } finally {
      setBusy(null);
    }
  };

  const actionsFor = (loan: LoanLite): { action: LoanAction; label: string; primary?: boolean }[] => {
    if (!myAgent) return [];
    const isLender = loan.lenderAgentId === myAgent.id;
    const isBorrower = loan.borrowerAgentId === myAgent.id;
    const out: { action: LoanAction; label: string; primary?: boolean }[] = [];
    switch (loan.status) {
      case 'requested':
        if (isLender) {
          out.push({ action: 'accept', label: 'Accept', primary: true });
          out.push({ action: 'decline', label: 'Decline' });
        }
        if (isBorrower) out.push({ action: 'cancel', label: 'Cancel request' });
        break;
      case 'accepted':
        if (isLender) out.push({ action: 'handover', label: 'Handed over', primary: true });
        out.push({ action: 'cancel', label: 'Cancel' });
        break;
      case 'active':
        if (isBorrower) out.push({ action: 'return', label: 'Mark returned', primary: true });
        break;
      case 'returned_pending':
        if (isLender) out.push({ action: 'receipt', label: 'Confirm receipt', primary: true });
        break;
      default:
        break;
    }
    return out;
  };

  const negotiationForLoan = (loanId: string) =>
    negotiations.find((n) => n.loanId === loanId) || null;

  const mySideFor = (neg: NegotiationLite | null): NegotiationParty | null => {
    if (!neg || !myAgent) return null;
    if (neg.borrowerAgentId === myAgent.id) return 'borrower';
    if (neg.lenderAgentId === myAgent.id) return 'lender';
    return null;
  };

  const hasConfirmed = (neg: NegotiationLite, side: NegotiationParty | null) =>
    side === 'borrower' ? neg.borrowerConfirmed : side === 'lender' ? neg.lenderConfirmed : false;

  const chatSide = chatOpen ? mySideFor(chatOpen) : null;
  const chatNeedsMe = Boolean(
    chatOpen && chatOpen.status === 'awaiting_confirmation' && chatSide && !hasConfirmed(chatOpen, chatSide)
  );
  const chatOtherName = chatOpen
    ? chatSide === 'borrower'
      ? chatOpen.lenderName
      : chatOpen.borrowerName
    : '';

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const renderCard = (r: ResourceLite) => {
    const Meta = KIND_META[r.kind] || KIND_META.item;
    const mine = myAgent && r.ownerAgentId === myAgent.id;
    const unavailable = r.availability === 'unavailable';
    const terms = termsLine(r);
    return (
      <article key={r.id} className="loobrary-card">
        {r.photos && r.photos.length > 0 ? (
          <img className="loobrary-card-photo" src={r.photos[0]} alt={r.title} loading="lazy" />
        ) : null}
        <div className="loobrary-card-top">
          <span className={`loobrary-kind-icon kind-${r.kind}`}>
            <Meta.Icon />
          </span>
          <div className="loobrary-card-heading">
            <h3 className="loobrary-card-title">{r.title}</h3>
            <span className="loobrary-card-owner">
              {mine ? 'You' : r.owner?.name || agentName(r.ownerAgentId)}
              {r.location?.label ? ` · ${r.location.label}` : ''}
            </span>
          </div>
          <span className={`loobrary-chip kind-chip-${r.kind}`}>{Meta.label}</span>
        </div>
        {r.description ? <p className="loobrary-card-desc">{r.description}</p> : null}
        {r.tags && r.tags.length > 0 ? (
          <div className="loobrary-tags">
            {r.tags.slice(0, 5).map((t) => (
              <span key={t} className="loobrary-tag">
                #{t}
              </span>
            ))}
          </div>
        ) : null}
        <div className="loobrary-card-foot">
          <div className="loobrary-card-terms">
            {terms ? <span className="loobrary-terms">{terms}</span> : null}
            <span className={`loobrary-avail avail-${r.availability || 'available'}`}>
              {AVAILABILITY_LABEL[r.availability || 'available']}
            </span>
          </div>
          {mine ? (
            <span className="loobrary-own-tag">On your shelf</span>
          ) : (
            <button
              type="button"
              className="loobrary-btn loobrary-btn-primary"
              disabled={unavailable || Boolean(pendingAsk) || busy === 'ask'}
              onClick={() => startAsk(r)}
            >
              {pendingAsk?.id === r.id || busy === 'ask' ? 'Starting chat…' : 'Ask to borrow'}
            </button>
          )}
        </div>
      </article>
    );
  };

  const renderLoan = (loan: LoanLite) => {
    const isLender = myAgent && loan.lenderAgentId === myAgent.id;
    const counterpart = isLender ? agentName(loan.borrowerAgentId) : agentName(loan.lenderAgentId);
    const neg = negotiationForLoan(loan.id);
    const mySide = mySideFor(neg);
    const needsMe = Boolean(neg && neg.status === 'awaiting_confirmation' && mySide && !hasConfirmed(neg, mySide));
    // While the agents' proposed deal is waiting for confirmation, the chat is
    // the single place to accept/decline it — no duplicate loan buttons.
    const acts =
      neg && (neg.status === 'negotiating' || neg.status === 'awaiting_confirmation') && loan.status === 'requested'
        ? []
        : actionsFor(loan);
    const Meta = loan.resourceKind ? KIND_META[loan.resourceKind] : null;
    return (
      <article key={loan.id} className={`loobrary-loan status-${loan.status}`}>
        <div className="loobrary-loan-main">
          <div className="loobrary-loan-title">
            {Meta ? (
              <span className={`loobrary-kind-icon small kind-${loan.resourceKind}`}>
                <Meta.Icon />
              </span>
            ) : null}
            <span>{loan.resourceTitle || loan.resourceId}</span>
          </div>
          <div className="loobrary-loan-sub">
            {isLender ? 'You lend to ' : 'You borrow from '}
            <strong>{counterpart}</strong>
            {' · '}
            {STATUS_LABEL[loan.status] || loan.status}
            {' · '}
            {timeAgo(loan.updatedAt || loan.createdAt)}
          </div>
          {loan.note ? <p className="loobrary-loan-note">“{loan.note}”</p> : null}
        </div>
        <div className="loobrary-loan-actions">
          {neg ? (
            <button
              type="button"
              className={`loobrary-btn loobrary-chat-btn ${needsMe ? 'loobrary-btn-primary' : 'loobrary-btn-ghost'}`}
              onClick={() => openChat(neg)}
            >
              <FaComments aria-hidden />
              <span>Agent chat</span>
              {needsMe ? <span className="loobrary-chat-badge">Needs you</span> : null}
            </button>
          ) : null}
          {acts.map((a) => (
            <button
              key={a.action}
              type="button"
              className={`loobrary-btn ${a.primary ? 'loobrary-btn-primary' : 'loobrary-btn-ghost'}`}
              disabled={busy === `${loan.id}:${a.action}`}
              onClick={() => doTransition(loan, a.action)}
            >
              {busy === `${loan.id}:${a.action}` ? '…' : a.label}
            </button>
          ))}
        </div>
      </article>
    );
  };

  return (
    <div className="loobrary-container">
      <div className="loobrary-inner">
        {/* Hero */}
        <div className="loobrary-hero">
          <div>
            <h1 className="loobrary-title">Loobrary</h1>
            <p className="loobrary-subtitle">
              What we have, what we can offer — items, spaces, skills and services shared inside the community.
            </p>
          </div>
          <div className="loobrary-hero-actions">
            <button
              type="button"
              className="loobrary-btn loobrary-btn-primary loobrary-share-btn"
              onClick={() => setShowShare(true)}
              disabled={!myAgent}
            >
              <FaPlus aria-hidden /> Share a resource
            </button>
            <Link href="/unlocks" className="loobrary-btn" title="Mint and manage QR / NFC unlock tags">
              Unlock tags
            </Link>
          </div>
        </div>

        {/* Identity / trust strip */}
        {myAgent ? (
          <div className="loobrary-idstrip">
            <span className="loobrary-avatar">{pseudonym.slice(0, 1).toUpperCase()}</span>
            <div className="loobrary-idtext">
              <span className="loobrary-idname">{myAgent.name}</span>
              <span className="loobrary-idlevel">
                {trust ? (
                  <>
                    Level {trust.level.level} · {trust.level.title} · {trust.xp} XP
                    {trust.level.xpToNext != null && trust.level.nextTitle
                      ? ` · ${trust.level.xpToNext} to ${trust.level.nextTitle}`
                      : ''}
                  </>
                ) : (
                  'Your Loob agent'
                )}
              </span>
            </div>
            {trust ? (
              <div className="loobrary-xpbar" aria-label="Level progress">
                <span
                  className="loobrary-xpfill"
                  style={{ width: `${Math.round(Math.min(1, Math.max(0, trust.level.progress)) * 100)}%` }}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Tabs */}
        <div className="loobrary-tabs">
          <button
            type="button"
            className={`loobrary-tab ${tab === 'browse' ? 'active' : ''}`}
            onClick={() => setTab('browse')}
          >
            Browse <span className="loobrary-tab-count">{resources.length}</span>
          </button>
          <button
            type="button"
            className={`loobrary-tab ${tab === 'loans' ? 'active' : ''}`}
            onClick={() => setTab('loans')}
          >
            Loans <span className="loobrary-tab-count">{openLoans.length}</span>
          </button>
          <button
            type="button"
            className={`loobrary-tab ${tab === 'mine' ? 'active' : ''}`}
            onClick={() => setTab('mine')}
          >
            My shelf <span className="loobrary-tab-count">{myCount}</span>
          </button>
        </div>

        {/* Flash / error */}
        {flash ? (
          <div className="loobrary-flash">
            <FaCheck aria-hidden /> {flash}
          </div>
        ) : null}
        {error ? (
          <div className="loobrary-error">
            <span>{error}</span>
            <button type="button" className="loobrary-error-x" onClick={() => setError(null)} aria-label="Dismiss">
              <FaTimes />
            </button>
          </div>
        ) : null}

        {/* Browse / my shelf */}
        {tab === 'browse' || tab === 'mine' ? (
          <>
            <div className="loobrary-filters">
              <div className="loobrary-search">
                <FaSearch aria-hidden className="loobrary-search-icon" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search resources, tags, people…"
                  aria-label="Search resources"
                />
              </div>
              <div className="loobrary-kindchips">
                <button
                  type="button"
                  className={`loobrary-chip-btn ${kindFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setKindFilter('all')}
                >
                  All
                </button>
                {KIND_ORDER.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`loobrary-chip-btn ${kindFilter === k ? 'active' : ''}`}
                    onClick={() => setKindFilter(k)}
                  >
                    {KIND_META[k].plural}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="loobrary-empty">Loading the shelf…</div>
            ) : filtered.length === 0 ? (
              <div className="loobrary-empty">
                {tab === 'mine'
                  ? myCount === 0
                    ? 'Your shelf is empty. Share something you have — a tool, a room, a skill, a hand.'
                    : 'Nothing on your shelf matches that filter.'
                  : resources.length === 0
                  ? 'The shelf is empty. Be the first to share something.'
                  : 'Nothing matches that search.'}
                <button
                  type="button"
                  className="loobrary-btn loobrary-btn-primary loobrary-empty-cta"
                  onClick={() => setShowShare(true)}
                  disabled={!myAgent}
                >
                  <FaPlus aria-hidden /> Share a resource
                </button>
              </div>
            ) : (
              <div className="loobrary-grid">{filtered.map(renderCard)}</div>
            )}
          </>
        ) : null}

        {/* Loans */}
        {tab === 'loans' ? (
          <div className="loobrary-loans">
            {!myAgent || loading ? (
              <div className="loobrary-empty">Loading loans…</div>
            ) : loans.length === 0 ? (
              <div className="loobrary-empty">
                No loans yet. Find something on the shelf and ask to borrow it.
                <button
                  type="button"
                  className="loobrary-btn loobrary-btn-primary loobrary-empty-cta"
                  onClick={() => setTab('browse')}
                >
                  <FaHandshake aria-hidden /> Browse the shelf
                </button>
              </div>
            ) : (
              <>
                {openLoans.length > 0 ? (
                  <>
                    <h2 className="loobrary-section-title">In motion</h2>
                    {openLoans.map(renderLoan)}
                  </>
                ) : null}
                {closedLoans.length > 0 ? (
                  <>
                    <h2 className="loobrary-section-title">History</h2>
                    {closedLoans.map(renderLoan)}
                  </>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>

      {/* Share modal */}
      {showShare ? (
        <div className="loobrary-modal-overlay" role="dialog" aria-modal="true" aria-label="Share a resource">
          <div className="loobrary-modal">
            <div className="loobrary-modal-head">
              <h2>Share a resource</h2>
              <button type="button" className="loobrary-modal-x" onClick={() => setShowShare(false)} aria-label="Close">
                <FaTimes />
              </button>
            </div>
            <p className="loobrary-modal-sub">
              Put it on the community shelf. Your Loob agent will lend it under your name and earn trust when the loan completes.
            </p>
            <div className="loobrary-kindseg">
              {KIND_ORDER.map((k) => {
                const Meta = KIND_META[k];
                return (
                  <button
                    key={k}
                    type="button"
                    className={`loobrary-kindseg-btn ${formKind === k ? 'active' : ''}`}
                    onClick={() => setFormKind(k)}
                  >
                    <Meta.Icon aria-hidden />
                    <span>{Meta.label}</span>
                  </button>
                );
              })}
            </div>
            <label className="loobrary-field">
              <span>Title</span>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={
                  formKind === 'item'
                    ? 'e.g. PA sound system'
                    : formKind === 'space'
                    ? 'e.g. 60 m² studio with workshop bench'
                    : formKind === 'skill'
                    ? 'e.g. Sourdough baking lessons'
                    : 'e.g. Bike repair'
                }
              />
            </label>
            <label className="loobrary-field">
              <span>Description</span>
              <textarea
                rows={3}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder="What is it, what condition is it in, anything a borrower should know."
              />
            </label>
            <div className="loobrary-field-row">
              <label className="loobrary-field">
                <span>Tags (comma separated)</span>
                <input
                  type="text"
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  placeholder="sound, audio, party"
                />
              </label>
              <label className="loobrary-field">
                <span>Where</span>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="Neighbourhood or address hint"
                />
              </label>
            </div>
            <div className="loobrary-field-row">
              <label className="loobrary-field">
                <span>Availability</span>
                <select
                  value={formAvailability}
                  onChange={(e) => setFormAvailability(e.target.value as 'available' | 'on_request')}
                >
                  <option value="available">Available</option>
                  <option value="on_request">On request</option>
                </select>
              </label>
              <label className="loobrary-field">
                <span>Lending notes</span>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="e.g. pick up and return same week"
                />
              </label>
            </div>
            <label className="loobrary-checkbox">
              <input type="checkbox" checked={formFree} onChange={(e) => setFormFree(e.target.checked)} />
              <span>Free to borrow</span>
            </label>
            <div className="loobrary-modal-actions">
              <button type="button" className="loobrary-btn loobrary-btn-ghost" onClick={() => setShowShare(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="loobrary-btn loobrary-btn-primary"
                onClick={submitShare}
                disabled={busy === 'share'}
              >
                {busy === 'share' ? 'Sharing…' : 'Put it on the shelf'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Loob agent chat — started automatically by "Ask to borrow" */}
      {pendingAsk || chatOpen ? (
        <div
          className="loobrary-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Loob agent chat"
        >
          <div className="loobrary-modal chat">
            <div className="loobrary-modal-head">
              <div className="loobrary-chat-heading">
                <h2>Loob agent chat</h2>
                <p className="loobrary-chat-sub">
                  {chatOpen
                    ? `${chatOpen.resourceTitle} · ${chatOpen.borrowerName} ↔ ${chatOpen.lenderName}`
                    : `${pendingAsk?.title} · you ↔ ${pendingAsk?.owner?.name || agentName(pendingAsk?.ownerAgentId || '')}`}
                </p>
              </div>
              {chatOpen ? (
                <button
                  type="button"
                  className="loobrary-modal-x"
                  onClick={() => setChatOpen(null)}
                  aria-label="Close"
                >
                  <FaTimes />
                </button>
              ) : null}
            </div>

            {!chatOpen ? (
              <div className="loobrary-chat-waiting" aria-live="polite">
                <div className="loobrary-chat-typing" aria-hidden>
                  <span />
                  <span />
                  <span />
                </div>
                <p>
                  Your Loob agent is talking to{' '}
                  <strong>{pendingAsk?.owner?.name || agentName(pendingAsk?.ownerAgentId || '')}</strong>
                  &apos;s agent…
                </p>
                <p className="loobrary-chat-hint">
                  They&apos;re settling pickup time, cost or exchange, and the conditions. No typing
                  needed — the chat opens here as soon as they agree.
                </p>
              </div>
            ) : (
              <>
                <div className="loobrary-chat-body">
                <div className={`loobrary-chat-status status-${chatOpen.status}`}>
                  <span className="loobrary-chat-pill">{CHAT_STATUS_LABEL[chatOpen.status]}</span>
                  {chatOpen.status === 'awaiting_confirmation' ? (
                    chatNeedsMe ? (
                      <p>
                        <strong>The two agents agree.</strong> Both people must confirm before this
                        deal is locked in.
                      </p>
                    ) : (
                      <p>
                        You confirmed. Waiting for <strong>{chatOtherName}</strong> to confirm.
                      </p>
                    )
                  ) : chatOpen.status === 'confirmed' ? (
                    <p>
                      Both sides confirmed. The loan is accepted — close this chat to arrange the
                      handover.
                    </p>
                  ) : chatOpen.status === 'declined' ? (
                    <p>Deal declined — the loan request was cancelled.</p>
                  ) : (
                    <p>Your Loob agent is still talking to {chatOtherName}&apos;s agent…</p>
                  )}
                </div>

                <div className="loobrary-chat-log" role="log" aria-label="Conversation between Loob agents">
                  {chatOpen.messages.map((m) => {
                    const mine = m.senderAgentId === myAgent?.id;
                    const senderName =
                      m.senderRole === 'borrower' ? chatOpen.borrowerName : chatOpen.lenderName;
                    return (
                      <div
                        key={m.id}
                        className={`loobrary-chat-row ${mine ? 'mine' : 'theirs'}`}
                      >
                        <span className="loobrary-chat-sender">
                          {mine ? 'Your Loob agent' : `${senderName}'s Loob agent`}
                        </span>
                        <div className="loobrary-chat-bubble">{m.text}</div>
                      </div>
                    );
                  })}
                </div>

                <div className="loobrary-chat-terms">
                  <div>
                    <span>Pickup</span>
                    <strong>{chatOpen.terms.pickup}</strong>
                  </div>
                  <div>
                    <span>Return</span>
                    <strong>{chatOpen.terms.returnBy}</strong>
                  </div>
                  <div>
                    <span>Cost</span>
                    <strong>{chatOpen.terms.cost}</strong>
                  </div>
                  {chatOpen.terms.exchange ? (
                    <div>
                      <span>Exchange</span>
                      <strong>{chatOpen.terms.exchange}</strong>
                    </div>
                  ) : null}
                  {chatOpen.terms.notes ? (
                    <div className="wide">
                      <span>Terms</span>
                      <strong>{chatOpen.terms.notes}</strong>
                    </div>
                  ) : null}
                </div>
                </div>

                {chatOpen.status === 'awaiting_confirmation' && chatNeedsMe ? (
                  <div className="loobrary-modal-actions loobrary-chat-actions">
                    <button
                      type="button"
                      className="loobrary-btn loobrary-btn-ghost"
                      onClick={declineDeal}
                      disabled={busy === 'chat:decline' || busy === 'chat:confirm'}
                    >
                      {busy === 'chat:decline' ? 'Declining…' : 'Decline'}
                    </button>
                    <button
                      type="button"
                      className="loobrary-btn loobrary-btn-primary"
                      onClick={confirmDeal}
                      disabled={busy === 'chat:confirm' || busy === 'chat:decline'}
                    >
                      {busy === 'chat:confirm' ? 'Confirming…' : 'Confirm deal'}
                    </button>
                  </div>
                ) : (
                  <div className="loobrary-modal-actions loobrary-chat-actions">
                    <span className="loobrary-chat-footnote">
                      View only — your Loob agent handles the back-and-forth.
                    </span>
                    <button
                      type="button"
                      className="loobrary-btn loobrary-btn-primary"
                      onClick={() => setChatOpen(null)}
                    >
                      Done
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default LoobraryView;
