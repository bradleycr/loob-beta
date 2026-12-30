// Loobrary — "While you were away" digest.
//
// The point of Loob is that the companions (daemons) keep working between
// visits: they talk to other people's companions, agree provisional deals, keep
// track of loans and spot matches for what their human asked for. When the
// person opens the app again this digest is what they see: the few real things
// that moved, each with one clear thing to do about them.
//
// Rules:
//   - Only facts from the graph. No filler items, no invented activity.
//   - Anything that waits on the person (a deal needing their yes, a returned
//     item to confirm) stays until they act on it, whatever its age.
//   - Everything else is news for RECENT_DAYS days only.

import * as engine from './engine';
import { listNegotiations } from './negotiation';
import type { Agent, Negotiation } from './types';

export const AWAY_DIGEST_RECENT_DAYS = 14;
export const AWAY_DIGEST_MAX_ITEMS = 6;

const DAY_MS = 24 * 60 * 60 * 1000;

export type AwayDigestAction =
  | { type: 'confirm_negotiation'; negotiationId: string; agentId: string }
  | { type: 'decline_negotiation'; negotiationId: string; agentId: string }
  | { type: 'open_negotiation'; negotiationId: string }
  | { type: 'loan_transition'; loanId: string; transition: 'accept' | 'return' | 'receipt'; agentId: string }
  | { type: 'vouch'; loanId: string; toAgentId: string; agentId: string }
  | { type: 'navigate'; view: 'Chat' | 'Loobrary' };

export interface AwayDigestItem {
  id: string;
  kind: 'negotiation' | 'loan' | 'vouch' | 'match';
  /** ISO timestamp of the thing that happened. */
  at: string;
  title: string;
  body: string;
  /** Terms or the matched thing, shown as one quiet line. */
  meta?: string;
  primary?: { label: string; action: AwayDigestAction };
  secondary?: { label: string; action: AwayDigestAction };
}

export interface AwayDigest {
  agent: { id: string; name: string } | null;
  companionId: string | null;
  items: AwayDigestItem[];
  generatedAt: string;
}

function safeAgent(id: string): Agent | null {
  try {
    return engine.getAgent(id);
  } catch {
    return null;
  }
}

function msOf(iso: string | undefined | null): number {
  if (!iso) return 0;
  const n = Date.parse(iso);
  return Number.isFinite(n) ? n : 0;
}

function termsLine(neg: Negotiation): string | undefined {
  const parts: string[] = [];
  const t = neg.terms;
  if (t?.cost) parts.push(t.cost);
  if (t?.pickup) parts.push(`pickup ${t.pickup}`);
  if (t?.returnBy) parts.push(`back by ${t.returnBy}`);
  if (t?.exchange) parts.push(t.exchange);
  return parts.length ? parts.join(' · ') : undefined;
}

export function buildAwayDigest(input: {
  ownerId: string;
  companionId?: string | null;
  now?: Date;
}): AwayDigest {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const recentCutoff = nowMs - AWAY_DIGEST_RECENT_DAYS * DAY_MS;
  const companionId = input.companionId ?? null;
  const agent = engine.findAgentByOwner(input.ownerId);
  if (!agent) {
    return { agent: null, companionId, items: [], generatedAt: now.toISOString() };
  }

  const items: AwayDigestItem[] = [];
  const loans = engine.listLoans({ agentId: agent.id });
  const loanById = new Map(loans.map((l) => [l.id, l] as const));
  const handledLoans = new Set<string>();

  // 1) Deals the companion already talked through with another companion and
  //    that are now waiting on this person's yes. These stay until acted on.
  const negotiations = listNegotiations({ agentId: agent.id });
  for (const neg of negotiations) {
    if (neg.status !== 'awaiting_confirmation') continue;
    const side: 'borrower' | 'lender' | null =
      neg.borrowerAgentId === agent.id
        ? 'borrower'
        : neg.lenderAgentId === agent.id
          ? 'lender'
          : null;
    if (!side) continue;
    const iConfirmed = side === 'borrower' ? neg.borrowerConfirmed : neg.lenderConfirmed;
    if (iConfirmed) continue;

    handledLoans.add(neg.loanId);
    const otherName = side === 'borrower' ? neg.lenderName : neg.borrowerName;
    const otherConfirmed = side === 'borrower' ? neg.lenderConfirmed : neg.borrowerConfirmed;
    const borrowing = side === 'borrower';
    items.push({
      id: `neg_${neg.id}`,
      kind: 'negotiation',
      at: neg.updatedAt || neg.createdAt || now.toISOString(),
      title: borrowing
        ? `I sorted out “${neg.resourceTitle}” with ${otherName}`
        : `${otherName} wants to borrow “${neg.resourceTitle}”`,
      body: otherConfirmed
        ? `${otherName} already said yes on their side. One tap from you and it's on.`
        : `Here's what ${otherName} and I agreed. Say yes and I'll lock it in.`,
      meta: termsLine(neg),
      primary: {
        label: 'Confirm',
        action: { type: 'confirm_negotiation', negotiationId: neg.id, agentId: agent.id },
      },
      secondary: {
        label: 'Read the conversation',
        action: { type: 'open_negotiation', negotiationId: neg.id },
      },
    });
  }

  // 2) Plain loans (no negotiation attached) that wait on this person.
  for (const loan of loans) {
    if (handledLoans.has(loan.id)) continue;
    const title = loan.resourceTitle || 'the item';
    const otherId = loan.lenderAgentId === agent.id ? loan.borrowerAgentId : loan.lenderAgentId;
    const otherName = safeAgent(otherId)?.name || 'Someone';
    const at = loan.updatedAt || loan.createdAt || now.toISOString();
    if (loan.status === 'requested' && loan.lenderAgentId === agent.id) {
      items.push({
        id: `loan_${loan.id}_accept`,
        kind: 'loan',
        at,
        title: `${otherName} wants to borrow “${title}”`,
        body: "Say yes and I'll set the handover.",
        primary: {
          label: 'Accept',
          action: { type: 'loan_transition', loanId: loan.id, transition: 'accept', agentId: agent.id },
        },
        secondary: { label: 'Open chat', action: { type: 'navigate', view: 'Chat' } },
      });
    } else if (loan.status === 'returned_pending' && loan.lenderAgentId === agent.id) {
      items.push({
        id: `loan_${loan.id}_receipt`,
        kind: 'loan',
        at,
        title: `${otherName} says they returned “${title}”`,
        body: "Confirm it's back with you and the loan is complete.",
        primary: {
          label: "It's back",
          action: { type: 'loan_transition', loanId: loan.id, transition: 'receipt', agentId: agent.id },
        },
      });
    }
  }

  // 3) Wins: loans that completed while away and still deserve a thank-you.
  const vouched = new Set(engine.vouchedLoanIds(agent.id));
  for (const loan of loans) {
    if (loan.status !== 'completed') continue;
    if (vouched.has(loan.id)) continue;
    const at = loan.completedAt || loan.updatedAt || loan.createdAt;
    if (msOf(at) < recentCutoff) continue;
    const otherId = loan.lenderAgentId === agent.id ? loan.borrowerAgentId : loan.lenderAgentId;
    const otherName = safeAgent(otherId)?.name || 'Someone';
    const title = loan.resourceTitle || 'the item';
    items.push({
      id: `vouch_${loan.id}`,
      kind: 'vouch',
      at,
      title: `“${title}” is back home. Loan complete.`,
      body: `${otherName} took good care of it. A vouch is the thank-you that builds their trust.`,
      primary: {
        label: `Vouch for ${otherName}`,
        action: { type: 'vouch', loanId: loan.id, toAgentId: otherId, agentId: agent.id },
      },
      secondary: { label: 'Open chat', action: { type: 'navigate', view: 'Chat' } },
    });
  }

  // 4) Things the companion found for a need this person expressed.
  const intents = engine.listIntents({ kind: 'need', agentId: agent.id });
  for (const intent of intents) {
    if (intent.active === false) continue;
    if (msOf(intent.createdAt) < recentCutoff) continue;
    // A need the companion already turned into a live deal is covered above.
    const alreadyNegotiating = negotiations.some(
      (n) =>
        n.status === 'awaiting_confirmation' &&
        safeAgent(n.lenderAgentId) !== null &&
        msOf(n.createdAt) >= msOf(intent.createdAt)
    );
    if (alreadyNegotiating) continue;
    let matches: ReturnType<typeof engine.findMatches>['matches'];
    try {
      matches = engine.findMatches(intent.id, { limit: 3 }).matches;
    } catch {
      matches = [];
    }
    const top = matches.find((m) => m.resource);
    if (!top?.resource) continue;
    const lenderName = safeAgent(top.resource.ownerAgentId)?.name || top.agent?.name || 'someone nearby';
    const count = matches.length;
    items.push({
      id: `match_${intent.id}`,
      kind: 'match',
      at: intent.createdAt,
      title: `Found ${count === 1 ? 'something' : `${count} things`} for “${intent.text}”`,
      body:
        count === 1
          ? `${lenderName} offers “${top.resource.title}”. Say the word and I'll ask for it.`
          : `Best so far: “${top.resource.title}” from ${lenderName}.`,
      meta: top.why?.length ? top.why.slice(0, 2).join(' · ') : undefined,
      primary: { label: 'See it', action: { type: 'navigate', view: 'Loobrary' } },
      secondary: { label: 'Open chat', action: { type: 'navigate', view: 'Chat' } },
    });
  }

  items.sort((a, b) => msOf(b.at) - msOf(a.at));
  return {
    agent: { id: agent.id, name: agent.name },
    companionId,
    items: items.slice(0, AWAY_DIGEST_MAX_ITEMS),
    generatedAt: now.toISOString(),
  };
}
