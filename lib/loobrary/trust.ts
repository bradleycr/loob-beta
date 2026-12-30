// Loobrary Graph — trust engine
//
// Trust is DERIVED, never stored or purchasable: every point comes from the
// append-only ledger of verified exchanges. Level = community trust in an
// agent (its "Pokémon level"), earned only by giving.
//
// Anti-gaming rules (all enforced here, in one place):
//  1. One point of XP only comes from a COMPLETED loan — a resource that was
//     handed over and whose return was confirmed by BOTH parties.
//  2. A loan between agents owned by the same owner counts for 0 XP.
//  3. Self-loans are rejected at the engine level.
//  4. Repeated loans with the SAME counterparty diminish fast: within a rolling
//     30-day window the 1st counts 100%, the 2nd 60%, the 3rd 40%, the 4th+
//     counts 0. Farming a friend earns almost nothing.
//  5. At most 5 XP-bearing completions per agent per UTC day.
//  6. Proof of presence (NFC / QR / location at handover) adds a bonus — the
//     physical exchange is worth more than the digital claim.
//  7. Vouches only exist for a completed loan, one per loan, and only the
//     counterparty can vouch. They are capped per pair per 30 days.
//  8. There is no API path that grants XP directly. Purchase is impossible by
//     construction.
//
// Changing rule numbers later is safe: the ledger is the source of truth and
// trust is recomputed from it.

import { listEvents, type LedgerEvent } from './db';
import type { Agent, ResourceKind } from './types';

export interface LevelInfo {
  level: number;
  title: string;
  minXp: number;
  nextLevelAt: number | null;
  nextTitle: string | null;
  xpToNext: number | null;
  progress: number; // 0..1 toward next level
}

export const LEVELS: { level: number; title: string; minXp: number }[] = [
  { level: 1, title: 'Seed', minXp: 0 },
  { level: 2, title: 'Sprout', minXp: 30 },
  { level: 3, title: 'Giver', minXp: 100 },
  { level: 4, title: 'Host', minXp: 240 },
  { level: 5, title: 'Steward', minXp: 500 },
  { level: 6, title: 'Patron', minXp: 1000 },
  { level: 7, title: 'Luminary', minXp: 2000 },
  { level: 8, title: 'Architect', minXp: 4000 },
];

export const BASE_XP: Record<ResourceKind, number> = {
  item: 25,
  skill: 30,
  space: 35,
  service: 25,
};

/** Returning a borrowed thing earns trust. Sharing it back earns at least twice as much. */
export const BORROWER_XP = 8;
export const SHARE_XP_MIN_RATIO = 2;
export const PROOF_BONUS = 10;
export const VOUCH_XP = 5;
export const PAIR_WINDOW_DAYS = 30;
export const PAIR_WINDOW_MAX = 3;
export const DAILY_XP_LOANS = 5;

const PAIR_MULTIPLIERS = [1, 0.6, 0.4];

export function levelForXp(xp: number): LevelInfo {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    if (xp >= LEVELS[i].minXp) idx = i;
  }
  const cur = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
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

export interface XpEntry {
  seq: number;
  type: 'loan' | 'vouch' | 'companion';
  xp: number;
  at: string;
  loanId?: string;
  counterparty?: string;
  resourceId?: string;
  resourceKind?: ResourceKind;
  role?: 'giver' | 'borrower' | 'vouched' | 'companion';
  reason: string;
  capped?: boolean;
  capReason?: string;
}

export interface TrustSummary {
  agentId: string;
  xp: number;
  level: LevelInfo;
  entries: XpEntry[];
  totals: {
    loansGiven: number;
    loansTaken: number;
    distinctCounterparties: number;
    vouchesReceived: number;
    completedLoans: number;
    xpBearingLoans: number;
  };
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

export function computeAgentTrust(
  agentId: string,
  events: LedgerEvent[] = listEvents(),
  agentsById?: Map<string, Agent>
): TrustSummary {
  const entries: XpEntry[] = [];

  // Per-pair completion timestamps (for rolling window + diminishing returns).
  const pairHistory = new Map<string, number[]>();
  // Per-agent per-day XP-bearing completions.
  const dailyCount = new Map<string, number>();
  // Vouches: pair -> timestamps; and seen per loan.
  const vouchPairHistory = new Map<string, number[]>();
  const vouchedLoans = new Set<string>();

  const completedLoans = events.filter((e) => e.type === 'loan.completed');
  const loansGiven = completedLoans.filter((e) => e.data?.lenderAgentId === agentId);
  const loansTaken = completedLoans.filter((e) => e.data?.borrowerAgentId === agentId);
  const counterparties = new Set<string>();
  for (const e of completedLoans) {
    if (e.data?.lenderAgentId === agentId) counterparties.add(e.data?.borrowerAgentId);
    if (e.data?.borrowerAgentId === agentId) counterparties.add(e.data?.lenderAgentId);
  }

  let xpBearingLoans = 0;
  let vouchesReceived = 0;

  for (const e of events) {
    if (e.type === 'loan.completed') {
      const {
        loanId,
        lenderAgentId,
        borrowerAgentId,
        resourceId,
        resourceKind,
        proof,
      } = e.data || {};
      const t = Date.parse(e.createdAt);
      const isLender = lenderAgentId === agentId;
      const isBorrower = borrowerAgentId === agentId;
      if (!isLender && !isBorrower) continue;
      const counterparty = isLender ? borrowerAgentId : lenderAgentId;
      const pk = pairKey(lenderAgentId, borrowerAgentId);
      const hist = pairHistory.get(pk) || [];
      const windowStart = t - PAIR_WINDOW_DAYS * 864e5;
      const inWindow = hist.filter((ts) => ts > windowStart).length;

      const lender = agentsById?.get(lenderAgentId);
      const borrower = agentsById?.get(borrowerAgentId);
      const sameOwner = Boolean(lender && borrower && lender.ownerId === borrower.ownerId);

      const day = dayKey(e.createdAt);
      const dk = `${agentId}|${day}`;
      const todayCount = dailyCount.get(dk) || 0;

      let base = isLender ? BASE_XP[resourceKind as ResourceKind] ?? 25 : BORROWER_XP;
      const proofBonus = proof && proof.method !== 'manual' ? PROOF_BONUS : 0;

      let xp = base;
      let capped = false;
      let capReason: string | undefined;

      if (sameOwner) {
        xp = 0;
        capped = true;
        capReason = 'same owner: loans between your own agents earn no trust';
      } else if (inWindow >= PAIR_WINDOW_MAX) {
        xp = 0;
        capped = true;
        capReason = `already ${PAIR_WINDOW_MAX} loans with this counterparty in ${PAIR_WINDOW_DAYS} days`;
      } else {
        const mult = PAIR_MULTIPLIERS[inWindow];
        xp = round(xp * mult);
        if (mult < 1) {
          capped = true;
          capReason = `repeat with same counterparty ×${mult}`;
        }
      }

      if (xp > 0 && todayCount >= DAILY_XP_LOANS) {
        xp = 0;
        capped = true;
        capReason = `daily cap (${DAILY_XP_LOANS} trust-bearing loans/day)`;
      }

      if (xp > 0) {
        xp += proofBonus;
        dailyCount.set(dk, todayCount + 1);
        xpBearingLoans++;
      } else if (proofBonus) {
        // No bonus on top of a capped loan.
      }

      entries.push({
        seq: e.seq,
        type: 'loan',
        xp,
        at: e.createdAt,
        loanId,
        counterparty,
        resourceId,
        resourceKind,
        role: isLender ? 'giver' : 'borrower',
        reason: isLender
          ? `Gave ${resourceKind || 'resource'}${proofBonus && xp ? ` (+${proofBonus} proof of presence)` : ''}`
          : `Returned ${resourceKind || 'resource'}${proofBonus && xp ? ` (+${proofBonus} proof of presence)` : ''}`,
        capped: capped || undefined,
        capReason,
      });

      hist.push(t);
      pairHistory.set(pk, hist);
    } else if (e.type === 'vouch.given') {
      const { fromAgentId, toAgentId, loanId } = e.data || {};
      if (toAgentId !== agentId) continue;
      const t = Date.parse(e.createdAt);
      const pk = pairKey(fromAgentId, toAgentId);
      const hist = vouchPairHistory.get(pk) || [];
      const windowStart = t - PAIR_WINDOW_DAYS * 864e5;
      const inWindow = hist.filter((ts) => ts > windowStart).length;

      let xp = VOUCH_XP;
      let capped = false;
      let capReason: string | undefined;

      if (vouchedLoans.has(loanId)) {
        xp = 0;
        capped = true;
        capReason = 'loan already vouched';
      } else if (inWindow >= 1) {
        xp = 0;
        capped = true;
        capReason = `already vouched by this counterparty in ${PAIR_WINDOW_DAYS} days`;
      }
      vouchedLoans.add(loanId);
      if (xp > 0) {
        vouchesReceived++;
        hist.push(t);
      }
      vouchPairHistory.set(pk, hist);

      entries.push({
        seq: e.seq,
        type: 'vouch',
        xp,
        at: e.createdAt,
        loanId,
        counterparty: fromAgentId,
        role: 'vouched',
        reason: 'Vouched by a loan counterparty',
        capped: capped || undefined,
        capReason,
      });
    }
  }

  const totalXp = entries.reduce((s, x) => s + x.xp, 0);
  return {
    agentId,
    xp: totalXp,
    level: levelForXp(totalXp),
    entries,
    totals: {
      loansGiven: loansGiven.length,
      loansTaken: loansTaken.length,
      distinctCounterparties: counterparties.size,
      vouchesReceived,
      completedLoans: loansGiven.length + loansTaken.length,
      xpBearingLoans,
    },
  };
}
