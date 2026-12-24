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
import { PARTY_MOTIFS, MOTIF_BY_ID, matchingResources, motifCompletion, type PartyMotif } from '../lib/motifs';
import './LoobraryView.css';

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

type Tab = 'browse' | 'loans' | 'mine' | 'loobricates' | 'kit';

interface LoobricateLite {
  id: string;
  name: string;
  description?: string;
  address?: string;
  members?: string[];
  admins?: string[];
  profilePhoto?: string;
  communityId?: string;
  community?: { id: string; name: string } | null;
}

function loobricateCommunityId(l: LoobricateLite): string {
  return l.community?.id || l.communityId || l.id;
}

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
  const [loobricates, setLoobricates] = useState<LoobricateLite[]>([]);
  const [communityFilter, setCommunityFilter] = useState<string>('all');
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
  const [formCommunityId, setFormCommunityId] = useState('');
  const [formPhotos, setFormPhotos] = useState<string[]>([]);
  const [formPhotoBusy, setFormPhotoBusy] = useState(false);
  const canUploadPhotos = Boolean(userId) && !userId.startsWith('anon-');

  const handleSharePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (!canUploadPhotos) {
      setError('Sign in to upload photos — we generate a cover for guests.');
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
  const [newLocation, setNewLocation] = useState('');
  const [newBusy, setNewBusy] = useState(false);

  const [pendingAsk, setPendingAsk] = useState<ResourceLite | null>(null);
  const [chatOpen, setChatOpen] = useState<NegotiationLite | null>(null);

  // Bespoke Party kit — collected motifs persist per browser.
  const [kitIds, setKitIds] = useState<string[]>([]);
  const [kitReady, setKitReady] = useState(false);
  const [huntMotif, setHuntMotif] = useState<PartyMotif | null>(null);
  const companionName = getCompanionById(typeof activeCompanion === 'string' ? activeCompanion : undefined)?.name || 'Loob';
  const kitCount = motifCompletion(kitIds);
  const kitComplete = kitCount >= PARTY_MOTIFS.length;

  useEffect(() => {
    try {
      const raw = localStorage.getItem('loob.partyKit.v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setKitIds(parsed.filter((id: unknown): id is string => typeof id === 'string' && !!MOTIF_BY_ID[id]));
        }
      }
    } catch {
      /* private mode / bad JSON — start with an empty kit */
    }
    setKitReady(true);
  }, []);

  useEffect(() => {
    if (!kitReady) return;
    try {
      localStorage.setItem('loob.partyKit.v1', JSON.stringify(kitIds));
    } catch {
      /* best-effort only */
    }
  }, [kitIds, kitReady]);

  const toggleKit = (motif: PartyMotif) => {
    const has = kitIds.includes(motif.id);
    const next = has ? kitIds.filter((id) => id !== motif.id) : [...kitIds, motif.id];
    setKitIds(next);
    setFlash(
      has
        ? `${motif.name} removed from your party kit.`
        : next.length >= PARTY_MOTIFS.length
          ? `${motif.name} added — your party kit is complete.`
          : `${motif.name} added to your party kit.`
    );
  };

  const sendHunt = (motif: PartyMotif) => {
    setHuntMotif(null);
    setFlash(`Sending ${companionName} to hunt for a real ${motif.name.toLowerCase()}…`);
    const shelfMatches = matchingResources(motif, resources) as ResourceLite[];
    const shelfLine = shelfMatches.length
      ? `Already on the Loobrary shelf: ${shelfMatches
          .slice(0, 4)
          .map((r) => `${r.title} (${r.owner?.name || agentName(r.ownerAgentId)})`)
          .join('; ')}. Point me to those first.`
      : 'Nothing matching is on the Loobrary shelf yet.';
    const prompt = `${motif.huntPrompt}\n\n${shelfLine}`;
    window.dispatchEvent(new CustomEvent('loob:navigate', { detail: 'Chat' }));
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('loob:chat-prompt', { detail: prompt }));
    }, 220);
  };

  const shareMotif = (motif: PartyMotif) => {
    setHuntMotif(null);
    setFormKind(motif.kind === 'Space' ? 'space' : motif.kind === 'Talent' ? 'skill' : 'item');
    setFormTitle(motif.name);
    setFormDesc(motif.blurb);
    setFormTags(motif.keywords.slice(0, 3).join(', '));
    setFormNotes('');
    setFormLocation('');
    setFormFree(true);
    setFormAvailability('available');
    setFormCommunityId('');
    setFormPhotos([]);
    setShowShare(true);
  };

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
      if (communityFilter !== 'all' && r.communityId !== communityFilter) return false;
      if (tab === 'mine' && myAgent && r.ownerAgentId !== myAgent.id) return false;
      if (q) {
        const hay = `${r.title} ${r.description} ${(r.tags || []).join(' ')} ${r.owner?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resources, kindFilter, query, tab, myAgent, communityFilter]);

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
    !!ownerId &&
    ((l.members || []).includes(ownerId) || (l.admins || []).includes(ownerId));

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  const createNewLoobricate = async () => {
    if (!newName.trim()) {
      setError('Give your Loobricate a name first.');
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
          location: newLocation.trim(),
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
      setNewLocation('');
      setShowNewLoobricate(false);
      setFlash(`Created “${created.name}”.`);
      await refresh(myAgent);
    } catch (e: any) {
      setError(e?.message || 'Could not create that Loobricate');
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
      setError(e?.message || 'Could not join that Loobricate');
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
        }),
      });
      setShowShare(false);
      setFormPhotos([]);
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
        {r.description ? (
          <p className="loobrary-card-desc">{r.description}</p>
        ) : (
          <p className="loobrary-card-desc is-empty">No description yet — ask {mine ? 'yourself' : 'the owner'} to add one.</p>
        )}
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
              {pendingAsk?.id === r.id || busy === 'ask'
                ? 'Starting chat…'
                : r.kind === 'service' || r.kind === 'skill'
                  ? 'Request'
                  : 'Ask to borrow'}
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

  const huntMatches = huntMotif ? (matchingResources(huntMotif, resources) as ResourceLite[]) : [];

  return (
    <div className="loobrary-container">
      <div className="loobrary-inner">
        {/* Hero */}
        <div className="loobrary-hero">
          <div>
            <span className="loobrary-eyebrow">Bespoke lending library</span>
            <h1 className="loobrary-title">Loobrary</h1>
            <p className="loobrary-subtitle">
              The lending library for real things — borrow gear, spaces, skills and services from people nearby.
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
            <Link href="/unlocks" className="loobrary-btn loobrary-btn-secondary" title="Mint and manage QR / NFC unlock tags">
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
                      ? ` · ${trust.level.xpToNext} XP to ${trust.level.nextTitle}`
                      : ''}
                  </>
                ) : (
                  'Your Loob agent'
                )}
              </span>
            </div>
            {trust ? (
              <div
                className="loobrary-xpbar"
                role="progressbar"
                aria-label="Level progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(Math.min(1, Math.max(0, trust.level.progress)) * 100)}
              >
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
            className={`loobrary-tab loobrary-tab-kit ${tab === 'kit' ? 'active' : ''}`}
            onClick={() => setTab('kit')}
          >
            Party kit <span className="loobrary-tab-count">{kitCount}/{PARTY_MOTIFS.length}</span>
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
          <button
            type="button"
            className={`loobrary-tab ${tab === 'loobricates' ? 'active' : ''}`}
            onClick={() => setTab('loobricates')}
          >
            Loobricates <span className="loobrary-tab-count">{loobricates.length}</span>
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
            {tab === 'browse' ? (
              <button type="button" className="loobrary-kit-banner" onClick={() => setTab('kit')}>
                <span className="loobrary-kit-banner-art" aria-hidden="true">
                  {PARTY_MOTIFS.slice(0, 4).map((motif) => (
                    <img key={motif.id} src={motif.image} alt="" width={58} height={58} />
                  ))}
                </span>
                <span className="loobrary-kit-banner-copy">
                  <span className="loobrary-kit-kicker">Bespoke · Party kit</span>
                  <strong>Collect the motifs. Send your companion for the real thing.</strong>
                  <small>
                    {kitComplete
                      ? 'Kit complete — time to hunt.'
                      : `${kitCount} of ${PARTY_MOTIFS.length} collected · open your kit`}
                  </small>
                </span>
                <span className="loobrary-kit-banner-cta">Open kit →</span>
              </button>
            ) : null}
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
                    {KIND_META[k].plural}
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
                      ? 'Your shelf is empty. Share something you have — a tool, a room, a skill, a hand.'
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

        {/* Bespoke Party kit */}
        {tab === 'kit' ? (
          <div className="loobrary-kit">
            <section className="loobrary-kit-hero">
              <div className="loobrary-kit-hero-copy">
                <span className="loobrary-kit-kicker">Bespoke · Party kit</span>
                <h2>Collect the motifs. Then find the real thing.</h2>
                <p>
                  Pick the pieces your party needs. Each one is a little pixel-art collectible — and when
                  you&apos;re ready, your companion goes hunting for the real speaker, room or singer, first
                  on the shelf and then out in the world.
                </p>
              </div>
              <div className="loobrary-kit-progress">
                <div className="loobrary-kit-progress-head">
                  <strong>
                    {kitCount} / {PARTY_MOTIFS.length}
                  </strong>
                  <span>{kitComplete ? 'Kit complete' : 'collected'}</span>
                </div>
                <div
                  className="loobrary-kit-pips"
                  role="progressbar"
                  aria-label="Party kit collected"
                  aria-valuemin={0}
                  aria-valuemax={PARTY_MOTIFS.length}
                  aria-valuenow={kitCount}
                >
                  {PARTY_MOTIFS.map((motif, index) => (
                    <span
                      key={motif.id}
                      className={`loobrary-kit-pip${index < kitCount ? ' is-filled' : ''}`}
                    />
                  ))}
                </div>
                <p className="loobrary-kit-progress-note">
                  {kitComplete
                    ? `All eight are in. Send ${companionName} to hunt.`
                    : `Collect a motif to add it. ${PARTY_MOTIFS.length - kitCount} to go.`}
                </p>
              </div>
            </section>

            <div className="loobrary-kit-grid">
              {PARTY_MOTIFS.map((motif) => {
                const matches = matchingResources(motif, resources);
                const collected = kitIds.includes(motif.id);
                return (
                  <article
                    key={motif.id}
                    className={`loobrary-motif-card${collected ? ' is-collected' : ''}`}
                  >
                    {collected ? <span className="loobrary-motif-stamp">In kit</span> : null}
                    <button
                      type="button"
                      className="loobrary-motif-art-btn"
                      onClick={() => setHuntMotif(motif)}
                      aria-label={`Open ${motif.name}`}
                    >
                      <img
                        src={motif.image}
                        alt=""
                        width={128}
                        height={128}
                        className="loobrary-motif-art"
                      />
                    </button>
                    <div className="loobrary-motif-meta">
                      <span className={`loobrary-motif-kind kind-${motif.kind.toLowerCase()}`}>
                        {motif.kind}
                      </span>
                      {matches.length > 0 ? (
                        <span className="loobrary-motif-onshelf">On shelf · {matches.length}</span>
                      ) : null}
                    </div>
                    <h3>{motif.name}</h3>
                    <p>{motif.blurb}</p>
                    <div className="loobrary-motif-actions">
                      <button
                        type="button"
                        className={`loobrary-btn ${collected ? 'loobrary-btn-collected' : 'loobrary-btn-primary'}`}
                        onClick={() => toggleKit(motif)}
                        aria-pressed={collected}
                      >
                        {collected ? 'In your kit ✓' : 'Collect'}
                      </button>
                      <button
                        type="button"
                        className="loobrary-btn loobrary-btn-ghost"
                        onClick={() => setHuntMotif(motif)}
                      >
                        Find real one
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <p className="loobrary-kit-foot">
              Motifs are for planning. Trust on the shelf is still earned only by lending.{' '}
              {kitComplete ? 'Kit complete — send your companion hunting.' : ''}
            </p>
          </div>
        ) : null}

        {/* Loobricates */}
        {tab === 'loobricates' ? (
          <div className="loobrary-communities">
            <div className="loobrary-community-toolbar">
              <div className="loobrary-community-toolbar-text">
                <strong>Loobricates</strong>
                <span>Each one is its own shelf. Join one to borrow and share there.</span>
              </div>
              <button
                type="button"
                className="loobrary-btn loobrary-btn-primary"
                onClick={() => {
                  setError(null);
                  setShowNewLoobricate((v) => !v);
                }}
              >
                <FaPlus aria-hidden /> {showNewLoobricate ? 'Close form' : 'New Loobricate'}
              </button>
            </div>

            {showNewLoobricate ? (
              <form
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
                    placeholder="What is this Loobricate for?"
                    maxLength={240}
                  />
                </label>
                <label className="loobrary-field">
                  <span>Location</span>
                  <input
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Neighbourhood or city"
                    maxLength={120}
                  />
                </label>
                <div className="loobrary-community-form-actions">
                  <button
                    type="submit"
                    className="loobrary-btn loobrary-btn-primary"
                    disabled={newBusy || !newName.trim()}
                  >
                    {newBusy ? 'Creating…' : 'Create Loobricate'}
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

            {loading ? (
              <div className="loobrary-empty">Loading Loobricates…</div>
            ) : loobricates.length === 0 ? (
              <div className="loobrary-empty">
                <span>No Loobricates yet. Create one and it will show up here as its own shelf.</span>
                <div className="loobrary-empty-actions">
                  <button
                    type="button"
                    className="loobrary-btn loobrary-btn-primary"
                    onClick={() => setShowNewLoobricate(true)}
                  >
                    <FaPlus aria-hidden /> New Loobricate
                  </button>
                </div>
              </div>
            ) : (
              <div className="loobrary-community-grid">
                {[...loobricates]
                  .sort((a, b) => Number(isMemberOf(b)) - Number(isMemberOf(a)))
                  .map((l) => {
                  const cid = loobricateCommunityId(l);
                  const count = resources.filter((r) => r.communityId === cid).length;
                  const memberCount = (l.members || []).length || (l.admins || []).length;
                  const member = isMemberOf(l);
                  const joining = busy === `join-${l.id}`;
                  return (
                    <article key={l.id} className="loobrary-community-card">
                      <div className="loobrary-community-head">
                        <span className={`loobrary-community-icon ${l.profilePhoto ? 'has-photo' : ''}`} aria-hidden>
                          {l.profilePhoto ? (
                            <img src={l.profilePhoto} alt="" loading="lazy" />
                          ) : (
                            <FaUsers />
                          )}
                        </span>
                        <div>
                          <h3 className="loobrary-community-name">
                            {l.name}
                            {member ? (
                              <span className="loobrary-community-badge">Joined</span>
                            ) : null}
                          </h3>
                          {l.address ? <p className="loobrary-community-sub">{l.address}</p> : null}
                        </div>
                      </div>
                      {l.description ? (
                        <p className="loobrary-community-desc">{l.description}</p>
                      ) : null}
                      <p className="loobrary-community-meta">
                        {memberCount} {memberCount === 1 ? 'member' : 'members'} · {count}{' '}
                        {count === 1 ? 'resource' : 'resources'}
                      </p>
                      <div className="loobrary-community-actions">
                        {!member ? (
                          <button
                            type="button"
                            className="loobrary-btn loobrary-btn-secondary"
                            onClick={() => joinExistingLoobricate(l)}
                            disabled={!myAgent || joining}
                          >
                            {joining ? 'Joining…' : 'Join'}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="loobrary-btn loobrary-btn-primary"
                          onClick={() => {
                            setCommunityFilter(cid);
                            setTab('browse');
                          }}
                        >
                          View shelf
                        </button>
                        <button
                          type="button"
                          className="loobrary-btn loobrary-btn-ghost"
                          onClick={() => {
                            setFormCommunityId(cid);
                            setShowShare(true);
                          }}
                          disabled={!myAgent}
                        >
                          <FaPlus aria-hidden /> Share here
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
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
        <ModalPortal>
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
            {loobricates.length > 0 ? (
              <label className="loobrary-field">
                <span>Loobricate</span>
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
            <div className="loobrary-field loobrary-photo-field">
              <span>Photos <em>up to 5 · optional</em></span>
              {formPhotos.length > 0 ? (
                <div className="loobrary-photo-grid">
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
                </div>
              ) : null}
              {canUploadPhotos ? (
                <label className="loobrary-upload-btn">
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={formPhotoBusy || formPhotos.length >= 5}
                    onChange={handleSharePhotoUpload}
                    style={{ display: 'none' }}
                  />
                  {formPhotoBusy
                    ? 'Uploading…'
                    : formPhotos.length >= 5
                      ? '5 photos — limit reached'
                      : formPhotos.length
                        ? 'Add another photo'
                        : 'Upload photos'}
                </label>
              ) : (
                <p className="loobrary-upload-note">Sign in to upload pictures.</p>
              )}
              <p className="loobrary-upload-note">
                {formPhotos.length
                  ? `${formPhotos.length} of 5 photos attached.`
                  : 'No photos? We generate a Loob card cover automatically.'}
              </p>
            </div>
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
                    Grounded in companion memory — {chatOpen.borrowerName}:{' '}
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
        </ModalPortal>
      ) : null}

      {/* Party kit hunt modal */}
      {huntMotif ? (
        <ModalPortal>
          <div
            className="loobrary-modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`Hunt a real ${huntMotif.name}`}
          >
            <div className="loobrary-modal loobrary-hunt-modal">
              <div className="loobrary-modal-head">
                <div>
                  <span className="loobrary-kit-kicker">Bespoke · {huntMotif.kind}</span>
                  <h2>{huntMotif.name}</h2>
                </div>
                <button
                  type="button"
                  className="loobrary-modal-x"
                  onClick={() => setHuntMotif(null)}
                  aria-label="Close"
                >
                  <FaTimes />
                </button>
              </div>

              <div className="loobrary-hunt-top">
                <div className="loobrary-hunt-art" aria-hidden="true">
                  <img src={huntMotif.image} alt="" width={160} height={160} />
                </div>
                <div>
                  <p className="loobrary-hunt-blurb">{huntMotif.blurb}</p>
                  <p className="loobrary-hunt-hint">
                    Collect the motif for your kit, then let {companionName} look for the real version
                    — first on the shelf, then out in the world.
                  </p>
                </div>
              </div>

              <div className="loobrary-hunt-shelf">
                <h3>Real versions on the shelf</h3>
                {huntMatches.length === 0 ? (
                  <p className="loobrary-hunt-empty">
                    Nothing matching on the shelf yet. Send {companionName} hunting, or share one
                    you know of.
                  </p>
                ) : (
                  <ul>
                    {huntMatches.slice(0, 4).map((resource) => (
                      <li key={resource.id}>
                        <div>
                          <strong>{resource.title}</strong>
                          <span>
                            {KIND_META[resource.kind]?.label || resource.kind} ·{' '}
                            {resource.owner?.name || agentName(resource.ownerAgentId)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="loobrary-btn loobrary-btn-primary"
                          onClick={() => {
                            setHuntMotif(null);
                            void startAsk(resource);
                          }}
                        >
                          Ask to borrow
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="loobrary-modal-actions loobrary-hunt-actions">
                <button
                  type="button"
                  className="loobrary-btn loobrary-btn-ghost"
                  onClick={() => shareMotif(huntMotif)}
                >
                  Share one
                </button>
                <button
                  type="button"
                  className="loobrary-btn loobrary-btn-ghost"
                  onClick={() => {
                    toggleKit(huntMotif);
                    setHuntMotif(null);
                  }}
                >
                  {kitIds.includes(huntMotif.id) ? 'Remove from kit' : 'Collect this motif'}
                </button>
                <button
                  type="button"
                  className="loobrary-btn loobrary-btn-hunt"
                  onClick={() => sendHunt(huntMotif)}
                >
                  Send {companionName} hunting →
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      ) : null}
    </div>
  );
};

export default LoobraryView;
