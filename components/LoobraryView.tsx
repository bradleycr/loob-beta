'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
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
  FaUsers,
} from 'react-icons/fa';
import { useGlobalState } from './GlobalStateContext';
import { getCompanionById } from '../lib/companions';
import { uploadImage } from '../lib/supabase/client';
import Link from 'next/link';
import './LoobraryView.css';
import LocationPicker, { EMPTY_PICKED_LOCATION, type PickedLocation } from './LocationPicker';
import SpacesList from './SpacesList';
import { loobraryTabFromSearch, urlForLoobraryTab, type LoobraryTab } from '../lib/viewPaths';
import TrustStanding from './TrustStanding';

/**
 * The app shell's <main> applies a transform for page transitions, which turns it
 * into the containing block for position:fixed descendants. A modal rendered
 * inside <main> is therefore clipped to the content area and slides under the
 * fixed bottom nav. Portaling to <body> restores true full-viewport modals.
 */
function ModalPortal({ children }: { children: React.ReactNode }) {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}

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
// Vouch is not a loan state transition — it goes to POST /vouch — but it lives
// on the same action row so a completed loan has one clear next step.
type LoanRowAction = LoanAction | 'vouch';

interface AgentLite {
  id: string;
  kind: string;
  ownerId: string;
  name: string;
  description?: string;
  companionId?: string;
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
  houseGear?: boolean;
  minTrustLevel?: number;
  /** Set on the server for seed-character listings: an example, not a real neighbour's. */
  example?: boolean;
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
  action?: 'propose' | 'counter' | 'accept' | 'decline' | 'confirm';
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
  borrowerCompanionId?: string;
  lenderCompanionId?: string;
  borrowerMemoryCount?: number;
  lenderMemoryCount?: number;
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

function formatAgentStamp(iso?: string): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const day = date.getDate();
  const month = date.toLocaleString('en-GB', { month: 'short' });
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month}, ${hh}:${mm}`;
}

function noteCountLabel(count?: number): string {
  const n = count || 0;
  return `${n} note${n === 1 ? '' : 's'}`;
}

function fallbackAction(index: number, total: number): NegotiationMessageLite['action'] {
  if (index === 0) return 'propose';
  if (index === total - 1) return 'confirm';
  if (index === total - 2) return 'accept';
  return 'counter';
}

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
  companions?: {
    companionId: string;
    name: string;
    xp: number;
    level: {
      level: number;
      title: string;
      progress: number;
      xpToNext: number | null;
      nextTitle: string | null;
    };
  }[];
  companionFeedXp?: number;
}

const KIND_META: Record<ResourceKind, { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  item: { label: 'Gear', Icon: FaBoxOpen },
  space: { label: 'Space', Icon: FaDoorOpen },
  skill: { label: 'Skill', Icon: FaLightbulb },
  // Legacy listings saved as "service" now sit under Skill.
  service: { label: 'Skill', Icon: FaLightbulb },
};

const KIND_ORDER: ResourceKind[] = ['space', 'item', 'skill'];
const normalizeKind = (kind: ResourceKind): ResourceKind => (kind === 'service' ? 'skill' : kind);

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

import { pendingLoanCardStatus } from '@/lib/loobrary/loanStatus';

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

// The graph adds the resource kind as a tag ("item", "space", "skill") for
// search. It is internal: never show it as a public tag.
const INTERNAL_TAG_KINDS = new Set(['item', 'space', 'skill', 'service']);
function publicTags(tags?: string[] | null): string[] {
  return (tags || []).filter((t) => t && !INTERNAL_TAG_KINDS.has(String(t).toLowerCase()));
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

type Tab = 'browse' | 'spaces' | 'loans' | 'mine';

interface LoobricateLite {
  id: string;
  name: string;
  description?: string;
  address?: string;
  addressLine1?: string;
  city?: string;
  /** What kind of place it is: community, venue, gear or talent. */
  type?: string;
  latitude?: number | null;
  longitude?: number | null;
  members?: string[];
  admins?: string[];
  profilePhoto?: string;
  communityId?: string;
  community?: { id: string; name: string } | null;
  joinPolicy?: 'open' | 'invite';
  /** Count only: the public list never carries member ids. */
  memberCount?: number;
  /** How many resources sit on this place's shelf, counted on the server. */
  resourceCount?: number;
  /** About the signed-in viewer only (set by the server from the session). */
  viewerIsMember?: boolean;
}

function loobricateCommunityId(l: LoobricateLite): string {
  return l.community?.id || l.communityId || l.id;
}

export const LoobraryView: React.FC<{
  /** A listing to show (from a companion chat link or ?view=Loobrary&resource=). */
  focusResource?: { id: string; nonce: number } | null;
}> = ({ focusResource }) => {
  const gs = useGlobalState();
  const userId = gs.userId || gs.user?.userId || '';
  const pseudonym = gs.displayName || gs.pseudonym || gs.user?.pseudonym || 'Loob explorer';
  const activeCompanion = gs.activeCompanion || gs.user?.activeCompanion || undefined;
  // Unlock tags is a Loob-admin tool (the server still demands the admin key).
  const isAdmin = Boolean((gs.user as { isAdmin?: boolean } | null | undefined)?.isAdmin);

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
  const [loobricates, setLoobricates] = useState<LoobricateLite[]>([]);
  const [communityFilter, setCommunityFilter] = useState<string>('all');
  const [agents, setAgents] = useState<Record<string, AgentLite>>({});
  const [myAgent, setMyAgent] = useState<AgentLite | null>(null);
  const [trust, setTrust] = useState<TrustLite | null>(null);
  const [loans, setLoans] = useState<LoanLite[]>([]);
  const [vouchedLoanIds, setVouchedLoanIds] = useState<string[]>([]);
  const [negotiations, setNegotiations] = useState<NegotiationLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bootNonce, setBootNonce] = useState(0);
  const [detail, setDetail] = useState<ResourceLite | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  // Spaces has a linkable address (/loobrary?tab=spaces), so the tab starts
  // from the address bar and writes itself back there as it changes.
  const [tab, setTabState] = useState<Tab>(() => {
    if (typeof window === 'undefined') return 'browse';
    return (loobraryTabFromSearch(window.location.search) as Tab | null) || 'browse';
  });
  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    if (typeof window === 'undefined' || window.location.pathname !== '/loobrary') return;
    const url = urlForLoobraryTab(next as LoobraryTab);
    if (url === window.location.pathname + window.location.search) return;
    try {
      window.history.replaceState(window.history.state, '', url);
    } catch {
      /* the tab still works without the address change */
    }
  }, []);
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
  const [formCommunityId, setFormCommunityId] = useState('');
  const [formPhotos, setFormPhotos] = useState<string[]>([]);
  const [formPhotoBusy, setFormPhotoBusy] = useState(false);
  const [formHouseGear, setFormHouseGear] = useState(false);
  const [formMinTrustLevel, setFormMinTrustLevel] = useState(1);
  const canUploadPhotos = Boolean(userId) && !userId.startsWith('anon-');
  const shareTargetId = formCommunityId || (communityFilter !== 'all' ? communityFilter : '');
  const shareTarget = loobricates.find((l) => loobricateCommunityId(l) === shareTargetId);
  const canMarkHouseGear = Boolean(
    shareTarget && Boolean(userId) && (shareTarget.admins || []).some((a) => a === userId)
  );

  // Escape closes the share dialog (the chat modal below keeps its own).
  useEffect(() => {
    if (!showShare) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && busy !== 'share') setShowShare(false);
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [showShare, busy]);

  const handleSharePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (!canUploadPhotos) {
      setError('Sign in to upload photos. Guests get a generated cover.');
      return;
    }
    const slots = 5 - formPhotos.length;
    if (slots <= 0) {
      setError('You can add up to 5 photos.');
      return;
    }
    const valid = files
      .slice(0, slots)
      .filter((f) => {
        if (!f.type.startsWith('image/')) {
          setError('Please upload only image files.');
          return false;
        }
        if (f.size > 5 * 1024 * 1024) {
          setError('Each image must be under 5MB.');
          return false;
        }
        return true;
      });
    if (!valid.length) return;
    setFormPhotoBusy(true);
    setError(null);
    try {
      const uploaded = await Promise.all(
        valid.map((file) => uploadImage(file, 'entry-photos', 'loobrary-items', userId))
      );
      setFormPhotos((prev) => [...prev, ...uploaded.map((u) => u.url)].slice(0, 5));
    } catch (err: any) {
      setError(err?.message || 'Could not upload that photo.');
    } finally {
      setFormPhotoBusy(false);
    }
  };

  const removeSharePhoto = (url: string) => {
    setFormPhotos((prev) => prev.filter((p) => p !== url));
  };

  // Inline "new Loobricate" form on the Loobricates tab.
  const [showNewLoobricate, setShowNewLoobricate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPick, setNewPick] = useState<PickedLocation>(EMPTY_PICKED_LOCATION);
  const [newBusy, setNewBusy] = useState(false);

  const [pendingAsk, setPendingAsk] = useState<ResourceLite | null>(null);
  const [chatOpen, setChatOpen] = useState<NegotiationLite | null>(null);

  // Host-an-event results open the first proposed deal here.
  useEffect(() => {
    const onOpenNegotiation = async (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (!id) return;
      setTab('loans');
      try {
        const { negotiation } = await api<{ negotiation: NegotiationLite }>(
          `/negotiations/${id}`
        );
        setChatOpen(negotiation);
      } catch {
        /* stale link — leave the loans view */
      }
    };
    window.addEventListener('loob:open-negotiation', onOpenNegotiation);
    return () => window.removeEventListener('loob:open-negotiation', onOpenNegotiation);
  }, []);

  // The Map's empty state sends people here to start the first Loobricate.
  useEffect(() => {
    const openForm = () => {
      setTab('spaces');
      setShowNewLoobricate(true);
      window.requestAnimationFrame(() => {
        document.getElementById('loobrary-community-form')?.scrollIntoView({ block: 'center' });
      });
    };
    try {
      if (window.sessionStorage.getItem('loob:start-new-loobricate') === '1') {
        window.sessionStorage.removeItem('loob:start-new-loobricate');
        openForm();
      }
    } catch {
      /* storage is optional */
    }
    window.addEventListener('loob:new-loobricate', openForm);
    return () => window.removeEventListener('loob:new-loobricate', openForm);
  }, []);

  const refresh = useCallback(
    async (agent: AgentLite | null) => {
      try {
        const [{ resources: res }, { agents: ag }, loob] = await Promise.all([
          api<{ resources: ResourceLite[] }>('/resources?limit=200'),
          api<{ agents: AgentLite[] }>('/agents'),
          api<{ loobricates: LoobricateLite[] }>('/loobricates').catch(() => ({ loobricates: [] })),
        ]);
        setResources(res || []);
        setLoobricates(loob?.loobricates || []);
        const map: Record<string, AgentLite> = {};
        for (const a of ag || []) map[a.id] = a;
        setAgents(map);
        setLoadError(null);
        if (agent) {
          const [detail, loanRes, negRes] = await Promise.all([
            api<{ trust: TrustLite }>(`/agents/${agent.id}`),
            api<{ loans: LoanLite[]; vouchedLoanIds?: string[] }>(`/loans?agentId=${agent.id}`),
            api<{ negotiations: NegotiationLite[] }>(`/negotiations?agentId=${agent.id}`),
          ]);
          setTrust(detail.trust || null);
          setLoans(loanRes.loans || []);
          setVouchedLoanIds(loanRes.vouchedLoanIds || []);
          setNegotiations(negRes.negotiations || []);
        }
      } catch {
        setLoadError('Could not reach the Loobrary. Check your connection and try again.');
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
        } else if (pseudonym && mine.name !== pseudonym) {
          // Keep the public Loobrary name in step with a display-name change.
          const updated = await api<{ agent: AgentLite }>('/agents', {
            method: 'POST',
            body: JSON.stringify({
              id: mine.id,
              ownerId,
              name: pseudonym,
              companionId: mine.companionId || activeCompanion || undefined,
            }),
          });
          mine = updated.agent || { ...mine, name: pseudonym };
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
      } catch {
        if (!cancelled) setLoadError('Could not reach the Loobrary. Check your connection and try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId, bootNonce]);

  // Auto-clear flash messages
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 4000);
    return () => clearTimeout(t);
  }, [flash]);

  // "Open in one tap" from companion chat: a link to one listing switches to
  // Browse, narrows the grid to it and scrolls it into view.
  useEffect(() => {
    if (!focusResource || loading) return;
    const hit = resources.find((r) => r.id === focusResource.id);
    if (!hit) return;
    setTab('browse');
    setKindFilter('all');
    setCommunityFilter('all');
    setQuery(hit.title);
    const safeId = String(hit.id).replace(/[^a-zA-Z0-9_-]/g, '');
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-resource-id="${safeId}"]`);
      if (el && typeof (el as HTMLElement).scrollIntoView === 'function') {
        (el as HTMLElement).scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusResource?.id, focusResource?.nonce, loading]);

  // "View shelf" on a place card shows that place's whole shelf, fetched by
  // community id from the server: the same list the place page shows, and the
  // same number the card's resource count comes from.
  const [shelfResources, setShelfResources] = useState<ResourceLite[] | null>(null);
  useEffect(() => {
    if (communityFilter === 'all') {
      setShelfResources(null);
      return;
    }
    let cancelled = false;
    api<{ resources: ResourceLite[] }>(
      `/resources?communityId=${encodeURIComponent(communityFilter)}&limit=200`
    )
      .then((data) => {
        if (!cancelled) setShelfResources(Array.isArray(data?.resources) ? data.resources : []);
      })
      .catch(() => {
        if (!cancelled) setShelfResources(null);
      });
    return () => {
      cancelled = true;
    };
  }, [communityFilter, resources]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = communityFilter !== 'all' && shelfResources ? shelfResources : resources;
    return source.filter((r) => {
      if (kindFilter !== 'all' && normalizeKind(r.kind) !== kindFilter) return false;
      if (communityFilter !== 'all' && r.communityId !== communityFilter) return false;
      if (tab === 'mine' && myAgent && r.ownerAgentId !== myAgent.id) return false;
      if (q) {
        const hay = `${r.title} ${r.description} ${(r.tags || []).join(' ')} ${r.owner?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resources, shelfResources, kindFilter, query, tab, myAgent, communityFilter]);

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
  const isMemberOf = (l: LoobricateLite) =>
    Boolean(
      (ownerId && ((l.members || []).includes(ownerId) || (l.admins || []).includes(ownerId))) ||
        l.viewerIsMember
    );
  const memberCountOf = (l: LoobricateLite) =>
    typeof l.memberCount === 'number'
      ? l.memberCount
      : new Set([...(l.members || []), ...(l.admins || [])]).size;
  // The server decides membership by the verified session account; Leave is
  // only offered to a signed-in person.
  const canLeave = Boolean(gs.userId && !gs.isAnonymous);

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  const createNewLoobricate = async () => {
    if (!newName.trim()) {
      setError('Give your space a name first.');
      return;
    }
    try {
      setNewBusy(true);
      setError(null);
      const res = await fetch('/api/loobricates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          description: newDesc.trim(),
          location: newPick.label.trim(),
          latitude: newPick.latitude,
          longitude: newPick.longitude,
          ownerId: ownerId || undefined,
          creatorPseudonym: pseudonym,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      const created: LoobricateLite = {
        id: data._id || data.id,
        name: data.name,
        description: data.description,
        address: data.address,
        members: data.members || [],
        admins: data.admins || [],
        communityId: data.communityId,
        community: data.community || null,
      };
      setLoobricates((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
      try {
        const current = (gs.connectedLoobricates || []).map((c: any) =>
          typeof c === 'string' ? { id: c } : c
        ).filter((c: any) => c.id !== created.id);
        gs.setConnectedLoobricates?.([
          ...current,
          { ...created, role: 'admin', isLoobricate: true, dataType: 'loobricate' },
        ] as any);
      } catch {
        /* global state is a convenience mirror; the server row is authoritative */
      }
      setNewName('');
      setNewDesc('');
      setNewPick(EMPTY_PICKED_LOCATION);
      setShowNewLoobricate(false);
      setFlash(`Created “${created.name}”.`);
      await refresh(myAgent);
    } catch (e: any) {
      setError(e?.message || 'Could not create that space');
    } finally {
      setNewBusy(false);
    }
  };

  const joinExistingLoobricate = async (l: LoobricateLite) => {
    if (!myAgent) {
      setError('Your Loobrary agent is still starting. Try again in a moment.');
      return;
    }
    const cid = loobricateCommunityId(l);
    try {
      setBusy(`join-${l.id}`);
      setError(null);
      const joined = await api<any>(`/loobricates/${encodeURIComponent(cid)}/join`, {
        method: 'POST',
        body: JSON.stringify({ agentId: myAgent.id, ownerId: ownerId || undefined, name: pseudonym }),
      });
      if (joined?.loobricate) {
        setLoobricates((prev) =>
          prev.map((x) =>
            x.id === l.id
              ? {
                  ...x,
                  ...joined.loobricate,
                  communityId: joined.community?.id || x.communityId,
                  community: joined.community || x.community,
                }
              : x
          )
        );
      }
      setFlash(`Joined “${l.name}”.`);
      await refresh(myAgent);
    } catch (e: any) {
      setError(e?.message || 'Could not join that space');
    } finally {
      setBusy(null);
    }
  };

  const leaveExistingLoobricate = async (l: LoobricateLite) => {
    if (!ownerId) return;
    try {
      setBusy(`join-${l.id}`);
      setError(null);
      const res = await fetch(`/api/loobricates/${encodeURIComponent(l.id)}/members`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: ownerId, action: 'remove' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      try {
        gs.setConnectedLoobricates?.(
          (gs.connectedLoobricates || []).filter((c: any) =>
            typeof c === 'string' ? c !== l.id : c.id !== l.id
          ) as any
        );
      } catch {
        /* mirror only; the server row is authoritative */
      }
      setFlash(`You left “${l.name}”.`);
      await refresh(myAgent);
    } catch (e: any) {
      setError(e?.message || 'Could not leave that space');
    } finally {
      setBusy(null);
    }
  };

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
      const targetCommunity =
        formCommunityId || (communityFilter !== 'all' ? communityFilter : '');
      if (targetCommunity) {
        // Make sure this agent belongs to the chosen Loobricate before offering there.
        try {
          await api(`/loobricates/${encodeURIComponent(targetCommunity)}/join`, {
            method: 'POST',
            body: JSON.stringify({ agentId: myAgent.id }),
          });
        } catch {
          /* the offer below still reports a clear error if the community is unknown */
        }
      }
      await api('/resources', {
        method: 'POST',
        body: JSON.stringify({
          agentId: myAgent.id,
          communityId: targetCommunity || undefined,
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
          photos: formPhotos,
          houseGear: canMarkHouseGear && formHouseGear ? true : undefined,
          minTrustLevel: formMinTrustLevel > 1 ? formMinTrustLevel : undefined,
        }),
      });
      setShowShare(false);
      setFormPhotos([]);
      setFormHouseGear(false);
      setFormTitle('');
      setFormDesc('');
      setFormTags('');
      setFormNotes('');
      setFormLocation('');
      setFormFree(true);
      setFormKind('item');
      setFormAvailability('available');
      setFormCommunityId('');
      setFlash('Shared. It is on the shelf now.');
      await refresh(myAgent);
      if (targetCommunity) setCommunityFilter(targetCommunity);
      setTab('browse');
    } catch (e: any) {
      setError(e?.message || 'Could not share that resource');
    } finally {
      setBusy(null);
    }
  };

  const startAsk = async (resource: ResourceLite) => {
    // Examples are not borrowed: the server refuses too, but never even ask.
    if (resource.example) {
      setFlash(`“${resource.title}” is an example listing, not a real neighbour. Share something of your own instead.`);
      return;
    }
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
          ? 'Deal confirmed. The loan is accepted.'
          : 'Confirmed on your side. Waiting for the other person.'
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
      setFlash('Declined. The loan request was cancelled.');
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
        accept: 'Accepted. Arrange the handover when ready.',
        decline: 'Declined.',
        handover: 'Handed over. The loan is live.',
        return: 'Marked as returned. The lender will confirm receipt.',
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

  const doVouch = async (loan: LoanLite) => {
    if (!myAgent) return;
    const toAgentId = loan.lenderAgentId === myAgent.id ? loan.borrowerAgentId : loan.lenderAgentId;
    if (!toAgentId || toAgentId === myAgent.id) return;
    try {
      setBusy(`${loan.id}:vouch`);
      setError(null);
      await api('/vouch', {
        method: 'POST',
        body: JSON.stringify({ fromAgentId: myAgent.id, toAgentId, loanId: loan.id }),
      });
      setFlash(`Vouched for ${agentName(toAgentId)}. That's trust on the record.`);
      await refresh(myAgent);
    } catch (e: any) {
      const msg = String(e?.message || '');
      if (/already/i.test(msg)) {
        // Already vouched on this loan (e.g. from another tab) — resync quietly.
        setVouchedLoanIds((prev) => (prev.includes(loan.id) ? prev : [...prev, loan.id]));
        setFlash('You already vouched for this loan.');
        await refresh(myAgent).catch(() => {});
      } else {
        setError(msg || 'Could not vouch for that loan');
      }
    } finally {
      setBusy(null);
    }
  };

  const actionsFor = (loan: LoanLite): { action: LoanRowAction; label: string; primary?: boolean }[] => {
    if (!myAgent) return [];
    const isLender = loan.lenderAgentId === myAgent.id;
    const isBorrower = loan.borrowerAgentId === myAgent.id;
    const out: { action: LoanRowAction; label: string; primary?: boolean }[] = [];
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
      case 'completed': {
        // A finished loan is where trust is earned: let either side vouch for
        // the other once. The engine enforces one vouch per loan per agent.
        const other = isLender ? loan.borrowerAgentId : loan.lenderAgentId;
        if (
          (isLender || isBorrower) &&
          other &&
          other !== myAgent.id &&
          !vouchedLoanIds.includes(loan.id)
        ) {
          out.push({ action: 'vouch', label: `Vouch for ${agentName(other)}`, primary: true });
        }
        break;
      }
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
    const displayKind = normalizeKind(r.kind);
    const Meta = KIND_META[displayKind] || KIND_META.item;
    const mine = myAgent && r.ownerAgentId === myAgent.id;
    const unavailable = r.availability === 'unavailable';
    const terms = termsLine(r);
    const tags = publicTags(r.tags);
    return (
      <article
        key={r.id}
        className="loobrary-card loobrary-card-clickable"
        data-resource-id={r.id}
        onClick={() => setDetail(r)}
      >
        {r.photos && r.photos.length > 0 ? (
          <img className="loobrary-card-photo" src={r.photos[0]} alt={r.title} loading="lazy" />
        ) : null}
        <div className="loobrary-card-top">
          <span className={`loobrary-kind-icon kind-${displayKind}`}>
            <Meta.Icon />
          </span>
          <div className="loobrary-card-heading">
            <h3 className="loobrary-card-title">
              <button
                type="button"
                className="loobrary-card-open"
                onClick={(e) => {
                  e.stopPropagation();
                  setDetail(r);
                }}
              >
                {r.title}
              </button>
            </h3>
            <span className="loobrary-card-owner">
              {mine ? 'You' : r.owner?.name || agentName(r.ownerAgentId)}
              {r.location?.label ? ` · ${r.location.label}` : ''}
            </span>
          </div>
          <span className={`loobrary-chip kind-chip-${displayKind}`}>{Meta.label}</span>
          {r.houseGear ? <span className="loobrary-chip loobrary-chip-house">House gear</span> : null}
          {r.minTrustLevel && r.minTrustLevel > 1 ? (
            <span className="loobrary-chip">Level {r.minTrustLevel}+</span>
          ) : null}
          {r.example ? <span className="loobrary-chip loobrary-chip-example">Example</span> : null}
        </div>
        {r.description ? (
          <p className="loobrary-card-desc">{r.description}</p>
        ) : (
          <p className="loobrary-card-desc is-empty">No description yet. Ask {mine ? 'yourself' : 'the owner'} to add one.</p>
        )}
        {tags.length > 0 ? (
          <div className="loobrary-tags">
            {tags.slice(0, 5).map((t) => (
              <span key={t} className="loobrary-tag">
                #{t}
              </span>
            ))}
          </div>
        ) : null}
        {r.example ? (
          <div className="loobrary-card-example">
            <div className="loobrary-card-terms">
              {terms ? <span className="loobrary-terms">{terms}</span> : null}
              <span className={`loobrary-avail avail-${r.availability || 'available'}`}>
                {AVAILABILITY_LABEL[r.availability || 'available']}
              </span>
            </div>
            <p className="loobrary-example-note">
              Example only — a seed character, not a real neighbour, so there is nobody to borrow it from.
            </p>
            <Link
              className="loobrary-btn loobrary-btn-primary loobrary-btn-example"
              href="/?view=AddEntry"
              onClick={(e) => {
                e.stopPropagation();
                setDetail(null);
              }}
            >
              Share something of your own
            </Link>
          </div>
        ) : (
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
                disabled={
                  unavailable ||
                  Boolean(pendingAsk) ||
                  busy === 'ask' ||
                  Boolean(r.minTrustLevel && trust && trust.level.level < r.minTrustLevel)
                }
                onClick={(e) => {
                  e.stopPropagation();
                  startAsk(r);
                }}
              >
                {pendingAsk?.id === r.id || busy === 'ask'
                  ? 'Starting chat…'
                  : r.kind === 'service' || r.kind === 'skill'
                    ? 'Request'
                    : 'Ask to borrow'}
              </button>
            )}
          </div>
        )}
      </article>
    );
  };

  const renderLoan = (loan: LoanLite) => {
    const isLender = myAgent && loan.lenderAgentId === myAgent.id;
    const counterpart = isLender ? agentName(loan.borrowerAgentId) : agentName(loan.lenderAgentId);
    const neg = negotiationForLoan(loan.id);
    const mySide = mySideFor(neg);
    const needsMe = Boolean(neg && neg.status === 'awaiting_confirmation' && mySide && !hasConfirmed(neg, mySide));
    // While the deal waits for confirmations, say who has confirmed and who
    // it is waiting for instead of a flat "Requested".
    const pending = pendingLoanCardStatus({
      loanStatus: loan.status,
      counterpart,
      isLender: Boolean(isLender),
      negotiation: neg
        ? {
            status: neg.status,
            borrowerConfirmed: neg.borrowerConfirmed,
            lenderConfirmed: neg.lenderConfirmed,
          }
        : null,
    });
    const statusText = pending ? pending.label : STATUS_LABEL[loan.status] || loan.status;
    // While the agents' proposed deal is waiting for confirmation, the chat is
    // the single place to accept/decline it — no duplicate loan buttons.
    const acts =
      neg && (neg.status === 'negotiating' || neg.status === 'awaiting_confirmation') && loan.status === 'requested'
        ? []
        : actionsFor(loan);
    const loanKind = loan.resourceKind ? normalizeKind(loan.resourceKind) : null;
    const Meta = loanKind ? KIND_META[loanKind] : null;
    return (
      <article key={loan.id} className={`loobrary-loan status-${loan.status}`}>
        <div className="loobrary-loan-main">
          <div className="loobrary-loan-title">
            {Meta ? (
              <span className={`loobrary-kind-icon small kind-${loanKind}`}>
                <Meta.Icon />
              </span>
            ) : null}
            <span>{loan.resourceTitle || loan.resourceId}</span>
          </div>
          <div className="loobrary-loan-sub">
            {isLender ? 'You lend to ' : 'You borrow from '}
            <strong>{counterpart}</strong>
            {' · '}
            {statusText}
            {pending?.waiting ? <> · {pending.waiting}</> : null}
            {vouchedLoanIds.includes(loan.id) ? ' · Vouched' : ''}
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
              onClick={() => (a.action === 'vouch' ? doVouch(loan) : doTransition(loan, a.action))}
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
              The lending library for real things: borrow space, gear and skill from people nearby.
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
            {isAdmin ? (
              <Link href="/unlocks" className="loobrary-btn loobrary-btn-secondary" title="Mint and manage QR / NFC unlock tags">
                Unlock tags
              </Link>
            ) : null}
          </div>
        </div>

        {/* Identity / trust strip */}
        {myAgent ? (
          <div className="loobrary-idstrip">
            <span className="loobrary-avatar">{pseudonym.slice(0, 1).toUpperCase()}</span>
            <TrustStanding
              personName={myAgent.name}
              trust={trust}
              companion={(() => {
                const id = myAgent.companionId || (typeof activeCompanion === 'string' ? activeCompanion : undefined);
                const companion = getCompanionById(id);
                return companion ? { id: companion.id, name: companion.name, icon: companion.icon } : null;
              })()}
              looks={gs.companionLooks || gs.user?.companionLooks}
            />
          </div>
        ) : null}

        {/* Tabs */}
        <div className="loobrary-tabs">
          <button
            type="button"
            className={`loobrary-tab ${tab === 'browse' ? 'active' : ''}`}
            onClick={() => setTab('browse')}
          >
            Browse {loadError ? null : <span className="loobrary-tab-count">{resources.length}</span>}
          </button>
          <button
            type="button"
            className={`loobrary-tab ${tab === 'spaces' ? 'active' : ''}`}
            onClick={() => setTab('spaces')}
          >
            Spaces {loadError ? null : <span className="loobrary-tab-count">{loobricates.length}</span>}
          </button>
          <button
            type="button"
            className={`loobrary-tab ${tab === 'loans' ? 'active' : ''}`}
            onClick={() => setTab('loans')}
          >
            Loans {loadError ? null : <span className="loobrary-tab-count">{openLoans.length}</span>}
          </button>
          <button
            type="button"
            className={`loobrary-tab ${tab === 'mine' ? 'active' : ''}`}
            onClick={() => setTab('mine')}
          >
            My shelf {loadError ? null : <span className="loobrary-tab-count">{myCount}</span>}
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
        {loadError ? (
          <div className="loobrary-load-error" role="alert">
            <h2>Couldn&apos;t reach the Loobrary</h2>
            <p>The shelf didn&apos;t load, so there is nothing to show yet. Nothing was lost. Try again in a moment.</p>
            <button
              type="button"
              className="loobrary-btn loobrary-btn-primary"
              onClick={() => {
                setLoadError(null);
                setLoading(true);
                setBootNonce((n) => n + 1);
              }}
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Browse / my shelf */}
        {!loadError && (tab === 'browse' || tab === 'mine') ? (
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
                {query ? (
                  <button
                    type="button"
                    className="loobrary-search-clear"
                    aria-label="Clear search"
                    onClick={() => setQuery('')}
                  >
                    <FaTimes aria-hidden />
                  </button>
                ) : null}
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
                    {KIND_META[k].label}
                  </button>
                ))}
              </div>
              {loobricates.length > 0 ? (
                <div className="loobrary-kindchips loobrary-communitychips" aria-label="Filter by Loobricate">
                  <button
                    type="button"
                    className={`loobrary-chip-btn ${communityFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setCommunityFilter('all')}
                  >
                    All Loobricates
                  </button>
                  {loobricates.map((l) => {
                    const cid = loobricateCommunityId(l);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        className={`loobrary-chip-btn ${communityFilter === cid ? 'active' : ''}`}
                        onClick={() => setCommunityFilter(cid)}
                      >
                        {l.name}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {loading ? (
              <div className="loobrary-empty">Loading the shelf…</div>
            ) : filtered.length === 0 ? (
              <div className="loobrary-empty">
                <span>
                  {tab === 'mine'
                    ? myCount === 0
                      ? 'Your shelf is empty. Share something you have: a tool, a room, a skill, a hand.'
                      : 'Nothing on your shelf matches that filter.'
                    : resources.length === 0
                    ? 'The shelf is empty. Be the first to share something.'
                    : 'Nothing matches that search.'}
                </span>
                <div className="loobrary-empty-actions">
                  {resources.length > 0 && (query || kindFilter !== 'all' || communityFilter !== 'all') ? (
                    <button
                      type="button"
                      className="loobrary-btn loobrary-btn-secondary"
                      onClick={() => {
                        setQuery('');
                        setKindFilter('all');
                        setCommunityFilter('all');
                      }}
                    >
                      Clear filters
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="loobrary-btn loobrary-btn-primary"
                    onClick={() => setShowShare(true)}
                    disabled={!myAgent}
                  >
                    <FaPlus aria-hidden /> Share a resource
                  </button>
                </div>
              </div>
            ) : (
              <div className="loobrary-grid">{filtered.map(renderCard)}</div>
            )}
          </>
        ) : null}

        {/* Spaces: every Loobricate, near and far */}
        {!loadError && tab === 'spaces' ? (
          <div className="loobrary-communities" data-testid="spaces-panel">
            <div className="loobrary-community-toolbar">
              <div className="loobrary-community-toolbar-text">
                <strong>Spaces</strong>
                <span>Every space, near and far. Open one to see its shelf, join it to borrow and share there.</span>
              </div>
              <button
                type="button"
                className="loobrary-btn loobrary-btn-primary"
                onClick={() => {
                  setError(null);
                  setShowNewLoobricate((v) => !v);
                }}
              >
                <FaPlus aria-hidden /> {showNewLoobricate ? 'Close form' : 'New space'}
              </button>
            </div>

            {showNewLoobricate ? (
              <form
                id="loobrary-community-form"
                className="loobrary-community-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  createNewLoobricate();
                }}
              >
                <label className="loobrary-field">
                  <span>Name</span>
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Kottbusser Tool Circle"
                    maxLength={80}
                    autoFocus
                  />
                </label>
                <label className="loobrary-field">
                  <span>Description</span>
                  <input
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="What is this space for?"
                    maxLength={240}
                  />
                </label>
                <LocationPicker
                  value={newPick}
                  onChange={setNewPick}
                  idPrefix="loobrary-new-loc"
                />
                <div className="loobrary-community-form-actions">
                  <button
                    type="submit"
                    className="loobrary-btn loobrary-btn-primary"
                    disabled={newBusy || !newName.trim()}
                  >
                    {newBusy ? 'Creating…' : 'Create space'}
                  </button>
                  <button
                    type="button"
                    className="loobrary-btn loobrary-btn-ghost"
                    onClick={() => setShowNewLoobricate(false)}
                    disabled={newBusy}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : null}

            <SpacesList
              spaces={loobricates}
              loading={loading}
              canLeave={canLeave}
              canJoin={Boolean(myAgent)}
              busy={busy}
              isMember={isMemberOf}
              onJoin={joinExistingLoobricate}
              onLeave={leaveExistingLoobricate}
            />
          </div>
        ) : null}

        {/* Loans */}
        {!loadError && tab === 'loans' ? (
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

      {/* Resource detail sheet: public fields only, same action button as the card */}
      {detail ? (() => {
        const r = detail;
        const displayKind = normalizeKind(r.kind);
        const Meta = KIND_META[displayKind] || KIND_META.item;
        const mine = myAgent && r.ownerAgentId === myAgent.id;
        const unavailable = r.availability === 'unavailable';
        const terms = termsLine(r);
        const tags = publicTags(r.tags);
        return (
          <ModalPortal>
            <div className="loobrary-modal-overlay" role="dialog" aria-modal="true" aria-label={r.title} onClick={() => setDetail(null)}>
              <div className="loobrary-modal loobrary-detail" onClick={(e) => e.stopPropagation()}>
                <div className="loobrary-modal-head">
                  <h2>{r.title}</h2>
                  <button type="button" className="loobrary-modal-x" onClick={() => setDetail(null)} aria-label="Close">
                    <FaTimes />
                  </button>
                </div>
                {r.photos && r.photos.length > 0 ? (
                  <div className="loobrary-detail-photos">
                    {r.photos.map((src) => (
                      <img key={src} className="loobrary-detail-photo" src={src} alt={r.title} />
                    ))}
                  </div>
                ) : null}
                <div className="loobrary-detail-meta">
                  <span className={`loobrary-kind-icon kind-${displayKind}`}>
                    <Meta.Icon />
                  </span>
                  <span className={`loobrary-chip kind-chip-${displayKind}`}>{Meta.label}</span>
                  {r.houseGear ? <span className="loobrary-chip loobrary-chip-house">House gear</span> : null}
                  {r.example ? <span className="loobrary-chip loobrary-chip-example">Example</span> : null}
                  <span className={`loobrary-avail avail-${r.availability || 'available'}`}>
                    {AVAILABILITY_LABEL[r.availability || 'available']}
                  </span>
                </div>
                <dl className="loobrary-detail-facts">
                  <div>
                    <dt>Owner</dt>
                    <dd>{mine ? 'You' : r.owner?.name || agentName(r.ownerAgentId)}</dd>
                  </div>
                  {r.location?.label ? (
                    <div>
                      <dt>Where</dt>
                      <dd>{r.location.label}</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>Terms</dt>
                    <dd>{terms || 'Ask the owner'}</dd>
                  </div>
                </dl>
                {r.description ? (
                  <p className="loobrary-detail-desc">{r.description}</p>
                ) : (
                  <p className="loobrary-detail-desc is-empty">No description yet.</p>
                )}
                {tags.length > 0 ? (
                  <div className="loobrary-tags">
                    {tags.map((t) => (
                      <span key={t} className="loobrary-tag">
                        #{t}
                      </span>
                    ))}
                  </div>
                ) : null}
                <div className="loobrary-detail-foot">
                  {r.example ? (
                    <div className="loobrary-example-detail">
                      <p className="loobrary-example-note">
                        This is an example listing — a seed character, not a real neighbour — so there is nobody to borrow it from.
                      </p>
                      <Link
                        className="loobrary-btn loobrary-btn-primary"
                        href="/?view=AddEntry"
                        onClick={() => setDetail(null)}
                      >
                        Share something of your own
                      </Link>
                    </div>
                  ) : mine ? (
                    <span className="loobrary-own-tag">On your shelf</span>
                  ) : (
                    <button
                      type="button"
                      className="loobrary-btn loobrary-btn-primary"
                      disabled={
                        unavailable ||
                        Boolean(pendingAsk) ||
                        busy === 'ask' ||
                        Boolean(r.minTrustLevel && trust && trust.level.level < r.minTrustLevel)
                      }
                      onClick={() => {
                        setDetail(null);
                        startAsk(r);
                      }}
                    >
                      {pendingAsk?.id === r.id || busy === 'ask'
                        ? 'Starting chat…'
                        : r.kind === 'service' || r.kind === 'skill'
                          ? 'Request'
                          : 'Ask to borrow'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })() : null}

      {/* Share modal */}
      {showShare ? (
        <ModalPortal>
        <div
          className="loobrary-modal-overlay loobrary-share-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Share a resource"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && busy !== 'share') setShowShare(false);
          }}
        >
          <div className="loobrary-modal share">
            <div className="loobrary-share-head">
              <div>
                <p className="loobrary-share-eyebrow">New listing</p>
                <h2>Share a resource</h2>
              </div>
              <button
                type="button"
                className="loobrary-modal-x"
                onClick={() => setShowShare(false)}
                aria-label="Close"
              >
                <FaTimes />
              </button>
            </div>

            <div className="loobrary-share-body">
              {/* Live preview: what neighbours will see on the shelf */}
              {(() => {
                const Meta = KIND_META[formKind] || KIND_META.item;
                const previewTags = formTags
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .slice(0, 4);
                return (
                  <aside className="loobrary-share-preview" aria-hidden>
                    <span className="loobrary-share-preview-label">Preview</span>
                    <div className="loobrary-share-preview-card">
                      <div className="loobrary-share-preview-cover">
                        {formPhotos[0] ? (
                          <img src={formPhotos[0]} alt="" />
                        ) : (
                          <span className={`loobrary-share-preview-glyph kind-${formKind}`}>
                            <Meta.Icon />
                          </span>
                        )}
                      </div>
                      <div className="loobrary-share-preview-meta">
                        <span className={`loobrary-chip kind-chip-${formKind}`}>{Meta.label}</span>
                        {formHouseGear && canMarkHouseGear ? (
                          <span className="loobrary-chip loobrary-chip-house">House gear</span>
                        ) : null}
                      </div>
                      <h3 className={formTitle.trim() ? '' : 'is-placeholder'}>
                        {formTitle.trim() || 'Your title'}
                      </h3>
                      <p className={formDesc.trim() ? '' : 'is-placeholder'}>
                        {formDesc.trim() || 'A line or two about what it is and how to borrow it.'}
                      </p>
                      {previewTags.length > 0 ? (
                        <div className="loobrary-tags">
                          {previewTags.map((t) => (
                            <span key={t} className="loobrary-tag">#{t}</span>
                          ))}
                        </div>
                      ) : null}
                      <div className="loobrary-share-preview-foot">
                        <span>{formFree ? 'Free to borrow' : 'Paid terms'}</span>
                        <span>{formAvailability === 'available' ? 'Available' : 'On request'}</span>
                      </div>
                    </div>
                    <p className="loobrary-share-preview-hint">
                      {formPhotos.length
                        ? `${formPhotos.length} of 5 photos attached.`
                        : 'No photos? We generate a Loob card cover automatically.'}
                    </p>
                    <ul className="loobrary-share-tips">
                      <li>
                        <FaCheck aria-hidden />
                        <span>Your Loob agent answers requests for you.</span>
                      </li>
                      <li>
                        <FaCheck aria-hidden />
                        <span>You decide who borrows it, and when.</span>
                      </li>
                      <li>
                        <FaCheck aria-hidden />
                        <span>A finished loan adds to your trust score.</span>
                      </li>
                    </ul>
                  </aside>
                );
              })()}

              <div className="loobrary-share-form">
                <div className="loobrary-share-section">
                  <span className="loobrary-share-label">What are you sharing?</span>
                  <div className="loobrary-kindseg loobrary-kindseg--share">
                    {KIND_ORDER.map((k) => {
                      const Meta = KIND_META[k];
                      return (
                        <button
                          key={k}
                          type="button"
                          className={`loobrary-kindseg-btn ${formKind === k ? 'active' : ''}`}
                          aria-pressed={formKind === k}
                          onClick={() => setFormKind(k)}
                        >
                          <Meta.Icon aria-hidden />
                          <span>{Meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="loobrary-field loobrary-field--title">
                  <span>
                    Title <em>*</em>
                  </span>
                  <input
                    type="text"
                    value={formTitle}
                    autoFocus
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder={
                      formKind === 'item'
                        ? 'PA sound system'
                        : formKind === 'space'
                        ? '60 m² studio with workshop bench'
                        : 'DJ set or dance class'
                    }
                  />
                </label>

                <label className="loobrary-field">
                  <span>Description</span>
                  <textarea
                    rows={3}
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                    placeholder="What it is, its condition, anything a borrower should know."
                  />
                </label>

                <div className="loobrary-share-grid">
                  <label className="loobrary-field">
                    <span>Tags</span>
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

                {loobricates.length > 0 ? (
                  <label className="loobrary-field">
                    <span>Shelf</span>
                    <select
                      value={formCommunityId || (communityFilter !== 'all' ? communityFilter : '')}
                      onChange={(e) => setFormCommunityId(e.target.value)}
                    >
                      <option value="">My main shelf</option>
                      {loobricates.map((l) => (
                        <option key={l.id} value={loobricateCommunityId(l)}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

                {canMarkHouseGear ? (
                  <label className="loobrary-checkbox">
                    <input
                      type="checkbox"
                      checked={formHouseGear}
                      onChange={(e) => setFormHouseGear(e.target.checked)}
                    />
                    <span>House gear, kept at the venue for the space</span>
                  </label>
                ) : null}

                <label className="loobrary-field">
                  <span>Who can borrow this</span>
                  <select
                    value={formMinTrustLevel}
                    onChange={(e) => setFormMinTrustLevel(Number(e.target.value))}
                  >
                    <option value={1}>Anyone on Loob</option>
                    <option value={2}>Sprout and above</option>
                    <option value={3}>Giver and above</option>
                    <option value={4}>Host and above</option>
                    <option value={5}>Steward and above</option>
                  </select>
                </label>

                <div className="loobrary-share-section">
                  <span className="loobrary-share-label">Availability</span>
                  <div className="loobrary-share-seg" role="group" aria-label="Availability">
                    {(
                      [
                        { id: 'available', label: 'Available' },
                        { id: 'on_request', label: 'On request' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`loobrary-share-seg-btn ${formAvailability === opt.id ? 'active' : ''}`}
                        aria-pressed={formAvailability === opt.id}
                        onClick={() => setFormAvailability(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="loobrary-field">
                  <span>Lending notes</span>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Pick up and return same week"
                  />
                </label>

                <div className="loobrary-share-photos">
                  <span className="loobrary-share-label">
                    Photos <em>optional · up to 5</em>
                  </span>
                  <div className="loobrary-share-photo-row">
                    {formPhotos.map((url, index) => (
                      <div className="loobrary-photo-thumb" key={url}>
                        <img src={url} alt={`Photo ${index + 1}`} />
                        <button
                          type="button"
                          aria-label={`Remove photo ${index + 1}`}
                          onClick={() => removeSharePhoto(url)}
                        >
                          <FaTimes aria-hidden />
                        </button>
                      </div>
                    ))}
                    {canUploadPhotos && formPhotos.length < 5 ? (
                      <label
                        className={`loobrary-share-drop ${formPhotoBusy ? 'is-busy' : ''}`}
                        aria-label="Add photos"
                      >
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={formPhotoBusy}
                          onChange={handleSharePhotoUpload}
                          style={{ display: 'none' }}
                        />
                        <FaPlus aria-hidden />
                        <span>{formPhotoBusy ? 'Uploading…' : 'Add'}</span>
                      </label>
                    ) : null}
                    {!canUploadPhotos ? (
                      <p className="loobrary-upload-note">Sign in to upload pictures.</p>
                    ) : null}
                  </div>
                </div>

                <label className="loobrary-switch">
                  <input
                    type="checkbox"
                    checked={formFree}
                    onChange={(e) => setFormFree(e.target.checked)}
                  />
                  <span className="loobrary-switch-track" aria-hidden>
                    <span className="loobrary-switch-knob" />
                  </span>
                  <span className="loobrary-switch-copy">
                    <strong>Free to borrow</strong>
                    <em>Turn off for deposits or paid loans.</em>
                  </span>
                </label>
              </div>
            </div>

            <div className="loobrary-share-foot">
              <span className="loobrary-share-foot-hint">
                {formTitle.trim()
                  ? 'Lent under your name. Trust grows when the loan completes.'
                  : 'Add a title to put it on the shelf.'}
              </span>
              <div className="loobrary-share-foot-actions">
                <button
                  type="button"
                  className="loobrary-btn loobrary-btn-ghost"
                  onClick={() => setShowShare(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="loobrary-btn loobrary-btn-primary"
                  onClick={submitShare}
                  disabled={busy === 'share' || !formTitle.trim()}
                >
                  {busy === 'share' ? 'Sharing…' : 'Put it on the shelf'}
                </button>
              </div>
            </div>
          </div>
        </div>
        </ModalPortal>
      ) : null}

      {/* Loob agent chat — started automatically by "Ask to borrow" */}
      {pendingAsk || chatOpen ? (
        <ModalPortal>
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
                  needed: the chat opens here as soon as they agree.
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
                      Both sides confirmed. The loan is accepted, so close this chat and arrange the
                      handover.
                    </p>
                  ) : chatOpen.status === 'declined' ? (
                    <p>Deal declined. The loan request was cancelled.</p>
                  ) : (
                    <p>Your Loob agent is still talking to {chatOtherName}&apos;s agent…</p>
                  )}
                </div>

                <div className="loobrary-chat-log" role="log" aria-label="Conversation between Loob agents">
                  {chatOpen.messages.map((m, index) => {
                    const mine = m.senderAgentId === myAgent?.id;
                    const senderName =
                      m.senderRole === 'borrower' ? chatOpen.borrowerName : chatOpen.lenderName;
                    const senderAgent = agents[m.senderAgentId];
                    const persona =
                      getCompanionById(senderAgent?.companionId) ||
                      getCompanionById(
                        m.senderRole === 'borrower'
                          ? chatOpen.borrowerCompanionId
                          : chatOpen.lenderCompanionId
                      );
                    const speaker = persona
                      ? `${mine ? 'Your' : `${senderName}'s`} ${persona.name}`
                      : mine
                        ? 'Your Loob agent'
                        : `${senderName}'s Loob agent`;
                    const action = m.action || fallbackAction(index, chatOpen.messages.length);
                    const stamp = formatAgentStamp(m.at);
                    return (
                      <div
                        key={m.id}
                        className={`loobrary-chat-row ${mine ? 'mine' : 'theirs'}`}
                      >
                        <span className="loobrary-chat-sender">
                          {speaker} · {action}
                          {stamp ? ` · ${stamp}` : ''}
                        </span>
                        <div className="loobrary-chat-bubble">{m.text}</div>
                      </div>
                    );
                  })}
                </div>

                {chatOpen.borrowerMemoryCount || chatOpen.lenderMemoryCount ? (
                  <p className="loobrary-chat-grounding">
                    Grounded in companion memory: {chatOpen.borrowerName}:{' '}
                    {noteCountLabel(chatOpen.borrowerMemoryCount)} · {chatOpen.lenderName}:{' '}
                    {noteCountLabel(chatOpen.lenderMemoryCount)}
                  </p>
                ) : null}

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
                      View only. Your Loob agent handles the back-and-forth.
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
        </ModalPortal>
      ) : null}
    </div>
  );
};

export default LoobraryView;
