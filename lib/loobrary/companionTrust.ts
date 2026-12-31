// Companion levels — derived from the same append-only ledger as personal trust.
//
// A companion levels up when it actually finishes a deal with another agent:
// first when the two companions agree terms, then again when both humans
// confirm. Those points stay on the companion. A slice of them feeds the
// owner's general trust, so a companion that negotiates well lifts standing
// without replacing the heavier weight of sharing and returning real things.

import { listEvents, listNodes, type LedgerEvent } from './db';
import { getCompanionById } from '../companions';
import type { Agent, Negotiation } from './types';
import { levelForXp, type LevelInfo } from './trust';

export const COMPANION_LEVELS: { level: number; title: string; minXp: number }[] = [
  { level: 1, title: 'Cub', minXp: 0 },
  { level: 2, title: 'Helper', minXp: 20 },
  { level: 3, title: 'Partner', minXp: 50 },
  { level: 4, title: 'Ace', minXp: 100 },
  { level: 5, title: 'Champion', minXp: 180 },
];

/** Companions agreed a proposed deal. */
export const NEGOTIATION_AGREED_XP = 8;
/** Both humans confirmed that deal. */
export const NEGOTIATION_CONFIRMED_XP = 12;
/** Share of companion XP that feeds the owner's general trust. */
export const COMPANION_FEED_RATIO = 0.25;
export const COMPANION_PAIR_WINDOW_DAYS = 30;
export const COMPANION_PAIR_WINDOW_MAX = 3;
export const COMPANION_DAILY_XP = 5;

const PAIR_MULTIPLIERS = [1, 0.6, 0.4];

export interface CompanionAbility {
  id: string;
  title: string;
  unlockLevel: number;
  description: string;
}

const SHARED_ABILITIES: CompanionAbility[] = [
  {
    id: 'talk',
    title: 'Talk it through',
    unlockLevel: 1,
    description: 'Chat with you and with other companions.',
  },
  {
    id: 'negotiate',
    title: 'Open a deal',
    unlockLevel: 2,
    description: 'Start a borrow chat and bring back proposed terms.',
  },
  {
    id: 'fair-deal',
    title: 'Hold for a fair deal',
    unlockLevel: 3,
    description: 'Push back once when pickup, return or cost looks off.',
  },
  {
    id: 'trust-gate',
    title: 'Read trust gates',
    unlockLevel: 4,
    description: 'Warn you before asking for something above your trust level.',
  },
  {
    id: 'close',
    title: 'Close cleanly',
    unlockLevel: 5,
    description: 'Wrap a confirmed deal in fewer back-and-forths.',
  },
];

const SPECIALTY: Record<string, CompanionAbility> = {
  logis: {
    id: 'plan-loan',
    title: 'Plan the handover',
    unlockLevel: 3,
    description: 'Spell out pickup time, place and return in the deal notes.',
  },
  harmoni: {
    id: 'soft-ask',
    title: 'Ask gently',
    unlockLevel: 3,
    description: 'Keep the borrow request easy for the other person to accept.',
  },
  ash: {
    id: 'find-people',
    title: 'Find the right lender',
    unlockLevel: 3,
    description: 'Steer you toward people who actually share what you need.',
  },
  scout: {
    id: 'compare',
    title: 'Compare the shelf',
    unlockLevel: 3,
    description: 'Line up a short list before opening a negotiation.',
  },
  nexus: {
    id: 'intro',
    title: 'Make the intro',
    unlockLevel: 3,
    description: 'Name why this lender and this borrower fit.',
  },
  civis: {
    id: 'fair-split',
    title: 'Keep it fair',
    unlockLevel: 3,
    description: 'Flag terms that favour one side too heavily.',
  },
};

export function abilitiesForCompanion(companionId: string): CompanionAbility[] {
  const specialty = SPECIALTY[companionId];
  return specialty ? [...SHARED_ABILITIES, specialty] : [...SHARED_ABILITIES];
}

export function companionLevelForXp(xp: number): LevelInfo {
  let idx = 0;
  for (let i = 0; i < COMPANION_LEVELS.length; i++) {
    if (xp >= COMPANION_LEVELS[i].minXp) idx = i;
  }
  const cur = COMPANION_LEVELS[idx];
  const next = COMPANION_LEVELS[idx + 1] || null;
  return {
    level: cur.level,
    title: cur.title,
    minXp: cur.minXp,
    nextLevelAt: next ? next.minXp : null,
    nextTitle: next ? next.title : null,
    xpToNext: next ? next.minXp - xp : null,
    progress: next ? (xp - cur.minXp) / (next.minXp - cur.minXp) : 1,
  };
}

export interface CompanionXpEntry {
  seq: number;
  xp: number;
  at: string;
  negotiationId?: string;
  companionId: string;
  role: 'borrower' | 'lender';
  reason: string;
  capped?: boolean;
  capReason?: string;
}

export interface CompanionTrustSummary {
  companionId: string;
  name: string;
  xp: number;
  level: LevelInfo;
  abilities: CompanionAbility[];
  unlockedAbilityIds: string[];
  dealsAgreed: number;
  dealsConfirmed: number;
  entries: CompanionXpEntry[];
}

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join('|');
}

function round(n: number): number {
  return Math.round(n);
}

function negotiationsById(): Map<string, Negotiation> {
  const map = new Map<string, Negotiation>();
  for (const node of listNodes<Negotiation>('negotiation')) {
    map.set(node.id, node.data);
  }
  return map;
}

function companionIdFor(
  role: 'borrower' | 'lender',
  event: LedgerEvent,
  negotiations: Map<string, Negotiation>,
  agentsById?: Map<string, Agent>
): string {
  const fromEvent =
    role === 'borrower' ? event.data?.borrowerCompanionId : event.data?.lenderCompanionId;
  if (typeof fromEvent === 'string' && fromEvent) return fromEvent;
  const neg = event.data?.negotiationId ? negotiations.get(event.data.negotiationId) : undefined;
  const fromNeg = role === 'borrower' ? neg?.borrowerCompanionId : neg?.lenderCompanionId;
  if (fromNeg) return fromNeg;
  const agentId = role === 'borrower' ? event.data?.borrowerAgentId : event.data?.lenderAgentId;
  const agent = agentId ? agentsById?.get(agentId) : undefined;
  return agent?.companionId || 'base-loob';
}

/**
 * Companion XP for one Loobrary agent, keyed by companion id.
 * `negotiation.started` is written when the two companions have already agreed
 * terms, so that event is the "came to an agreement" moment.
 */
export function computeCompanionTrust(
  agentId: string,
  events: LedgerEvent[] = listEvents(),
  agentsById?: Map<string, Agent>,
  negotiations: Map<string, Negotiation> = negotiationsById()
): CompanionTrustSummary[] {
  const byCompanion = new Map<string, CompanionXpEntry[]>();
  const pairHistory = new Map<string, number[]>();
  const dailyCount = new Map<string, number>();
  const agreed = new Map<string, number>();
  const confirmed = new Map<string, number>();

  const bump = (companionId: string, entry: CompanionXpEntry) => {
    const list = byCompanion.get(companionId) || [];
    list.push(entry);
    byCompanion.set(companionId, list);
  };

  for (const event of events) {
    const isAgreed = event.type === 'negotiation.started';
    const isConfirmed = event.type === 'negotiation.confirmed';
    if (!isAgreed && !isConfirmed) continue;

    const borrowerAgentId = event.data?.borrowerAgentId;
    const lenderAgentId = event.data?.lenderAgentId;
    const isBorrower = borrowerAgentId === agentId;
    const isLender = lenderAgentId === agentId;
    if (!isBorrower && !isLender) continue;

    const role: 'borrower' | 'lender' = isLender ? 'lender' : 'borrower';
    const companionId = companionIdFor(role, event, negotiations, agentsById);
    const counterparty = isLender ? borrowerAgentId : lenderAgentId;
    const t = Date.parse(event.createdAt);
    const pk = pairKey(String(borrowerAgentId), String(lenderAgentId));
    const hist = pairHistory.get(pk) || [];
    const windowStart = t - COMPANION_PAIR_WINDOW_DAYS * 864e5;
    const inWindow = hist.filter((ts) => ts > windowStart).length;

    const lender = agentsById?.get(lenderAgentId);
    const borrower = agentsById?.get(borrowerAgentId);
    const sameOwner = Boolean(lender && borrower && lender.ownerId === borrower.ownerId);

    const day = dayKey(event.createdAt);
    const dk = `${agentId}|${companionId}|${day}`;
    const todayCount = dailyCount.get(dk) || 0;

    let xp = isConfirmed ? NEGOTIATION_CONFIRMED_XP : NEGOTIATION_AGREED_XP;
    let capped = false;
    let capReason: string | undefined;

    if (sameOwner) {
      xp = 0;
      capped = true;
      capReason = 'same owner: deals between your own agents earn no companion XP';
    } else if (isAgreed && inWindow >= COMPANION_PAIR_WINDOW_MAX) {
      xp = 0;
      capped = true;
      capReason = `already ${COMPANION_PAIR_WINDOW_MAX} deals with this counterparty in ${COMPANION_PAIR_WINDOW_DAYS} days`;
    } else if (isAgreed) {
      const mult = PAIR_MULTIPLIERS[inWindow];
      xp = round(xp * mult);
      if (mult < 1) {
        capped = true;
        capReason = `repeat with same counterparty ×${mult}`;
      }
    }

    if (xp > 0 && todayCount >= COMPANION_DAILY_XP) {
      xp = 0;
      capped = true;
      capReason = `daily cap (${COMPANION_DAILY_XP} companion deals/day)`;
    }

    if (xp > 0) {
      dailyCount.set(dk, todayCount + 1);
      if (isConfirmed) confirmed.set(companionId, (confirmed.get(companionId) || 0) + 1);
      else agreed.set(companionId, (agreed.get(companionId) || 0) + 1);
    }

    bump(companionId, {
      seq: event.seq,
      xp,
      at: event.createdAt,
      negotiationId: event.data?.negotiationId,
      companionId,
      role,
      reason: isConfirmed
        ? 'Both people confirmed the deal'
        : 'Came to an agreement with another companion',
      capped: capped || undefined,
      capReason,
    });

    // Pair history advances on agreement so a confirm of the same deal does
    // not count as a second pairing against the window.
    if (isAgreed) {
      hist.push(t);
      pairHistory.set(pk, hist);
    }
  }

  const ids = new Set<string>(byCompanion.keys());
  const self = agentsById?.get(agentId);
  if (self?.companionId) ids.add(self.companionId);

  return Array.from(ids)
    .map((companionId) => {
      const entries = byCompanion.get(companionId) || [];
      const xp = entries.reduce((sum, entry) => sum + entry.xp, 0);
      const level = companionLevelForXp(xp);
      const abilities = abilitiesForCompanion(companionId);
      const companion = getCompanionById(companionId);
      return {
        companionId,
        name: companion?.name || companionId,
        xp,
        level,
        abilities,
        unlockedAbilityIds: abilities
          .filter((ability) => ability.unlockLevel <= level.level)
          .map((ability) => ability.id),
        dealsAgreed: agreed.get(companionId) || 0,
        dealsConfirmed: confirmed.get(companionId) || 0,
        entries,
      };
    })
    .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
}

export function companionFeedXp(companions: CompanionTrustSummary[]): number {
  const total = companions.reduce((sum, companion) => sum + companion.xp, 0);
  return Math.floor(total * COMPANION_FEED_RATIO);
}

/** Keep personal trust titles, but expose the shared LevelInfo helper. */
export function personalLevelForXp(xp: number): LevelInfo {
  return levelForXp(xp);
}
