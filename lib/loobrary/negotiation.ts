// Loobrary Graph — agent-to-agent loan negotiation
//
// Clicking "Ask to borrow" starts a conversation between the borrower's Loob
// agent and the lender's Loob agent. The agents agree the practical shape of the
// deal (pickup time, return, cost/exchange, conditions). They cannot bind their
// humans: the result is a proposal that both people confirm (in the chat or via
// the email nudge). Only then does the graph loan move from requested to
// accepted. This mirrors the intent/negotiation/opportunity pattern from Index
// Network, with the transcript visible to both owners.

import crypto from 'node:crypto';
import { addEdge, appendEvent, listNodes, putNode, updateNodeData } from './db';
import { getAgent, getLoan, getResource, requestLoan, transitionLoan } from './engine';
import { getChatModel, getOpenAIClient } from '../openai-client';
import {
  LoobError,
  type Agent,
  type Loan,
  type LoanStatus,
  type Negotiation,
  type NegotiationMessage,
  type NegotiationParty,
  type NegotiationTerms,
  type Resource,
} from './types';

export interface NegotiationDraft {
  terms: NegotiationTerms;
  messages: { from: NegotiationParty; text: string }[];
}

const OPEN_LOAN_STATUSES: LoanStatus[] = ['requested', 'accepted', 'active', 'returned_pending'];
const ACTIVE_NEGOTIATION_STATUSES = ['negotiating', 'awaiting_confirmation', 'confirmed'];

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function cleanText(value: unknown, max = 420): string {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().slice(0, max)
    : '';
}

function dayLabel(date: Date): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Berlin',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

// ---------------------------------------------------------------------------
// Draft generation: cluster LLM when configured, local negotiator otherwise
// ---------------------------------------------------------------------------

export function defaultNegotiationDraft(
  resource: Resource,
  borrower: Agent,
  lender: Agent,
  now = new Date()
): NegotiationDraft {
  const pickupDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const returnDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const pickup = `${dayLabel(pickupDate)}, evening (18:00–19:00)`;
  const returnBy = `Within 7 days — by ${dayLabel(returnDate)}`;

  const terms = resource.lendingTerms || {};
  const currency = terms.currency || '€';
  let cost: string;
  if (terms.free) {
    cost = 'Free — no rental fee';
  } else if (terms.deposit && terms.deposit > 0) {
    cost = `${currency}${terms.deposit} refundable deposit; returned when the lender confirms receipt`;
  } else if (terms.notes) {
    cost = terms.notes;
  } else {
    cost = 'No set fee — open to a fair exchange or a hand in return';
  }

  const exchange = terms.free
    ? undefined
    : 'Borrower offers a hand with something in return or a fair swap';

  const notes =
    terms.notes?.trim() ||
    'Return clean and on time; agree the exact handover spot in the chat.';

  const location = resource.location?.label ? ` at ${resource.location.label}` : '';
  const title = resource.title;
  const description = resource.description ? ` (${resource.description})` : '';

  const messages: { from: NegotiationParty; text: string }[] = [
    {
      from: 'borrower',
      text: `Hi! This is ${borrower.name}'s Loob agent. ${borrower.name} would like to borrow “${title}” from ${lender.name}${description}. Is it available, and what pickup time and terms work for you?`,
    },
    {
      from: 'lender',
      text: `Hi — ${lender.name}'s Loob agent here. “${title}” is available. Terms: ${cost}. Pickup works ${pickup}${location}; return ${returnBy}. Does that suit ${borrower.name}?`,
    },
    {
      from: 'borrower',
      text: `That works for us. ${borrower.name} can pick up ${pickup}${location}. We agree to: ${cost}; return ${returnBy}; ${notes}${
        exchange ? ` Exchange: ${exchange}.` : ''
      }`,
    },
    {
      from: 'lender',
      text: `Agreed. I am sending this proposed deal to ${lender.name} for a final nod, and ${borrower.name}'s side will confirm too. Once both humans confirm, the loan is locked in and you'll get the handover details.`,
    },
  ];

  return { terms: { pickup, returnBy, cost, exchange, notes }, messages };
}

function parseJsonLoose(text: string): any {
  const stripped = (text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  try {
    return JSON.parse(stripped);
  } catch {
    /* fall through to brace extraction */
  }
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(stripped.slice(start, end + 1));
    } catch {
      /* ignore */
    }
  }
  return null;
}

function normalizeDraft(parsed: any, fallback: NegotiationDraft): NegotiationDraft {
  if (!parsed || typeof parsed !== 'object') return fallback;

  const t = parsed.terms && typeof parsed.terms === 'object' ? parsed.terms : {};
  const terms: NegotiationTerms = {
    pickup: cleanText(t.pickup, 160) || fallback.terms.pickup,
    returnBy: cleanText(t.returnBy, 160) || fallback.terms.returnBy,
    cost: cleanText(t.cost, 200) || fallback.terms.cost,
    exchange: cleanText(t.exchange, 200) || fallback.terms.exchange,
    notes: cleanText(t.notes, 260) || fallback.terms.notes,
  };

  const rawMessages = Array.isArray(parsed.messages) ? parsed.messages : [];
  const messages: { from: NegotiationParty; text: string }[] = [];
  for (const m of rawMessages) {
    const from = m?.from === 'lender' ? 'lender' : m?.from === 'borrower' ? 'borrower' : null;
    const text = cleanText(m?.text, 600);
    if (from && text) messages.push({ from, text });
  }

  // Require a clean alternating transcript that starts with the borrower and
  // ends with the lender handing the proposed deal back to the humans.
  const validShape =
    messages.length >= 4 &&
    messages.length <= 8 &&
    messages.length % 2 === 0 &&
    messages.every((m, i) => m.from === (i % 2 === 0 ? 'borrower' : 'lender'));

  return { terms, messages: validShape ? messages : fallback.messages };
}

export async function generateNegotiationDraft(
  resource: Resource,
  borrower: Agent,
  lender: Agent,
  now = new Date()
): Promise<NegotiationDraft> {
  const fallback = defaultNegotiationDraft(resource, borrower, lender, now);

  const hasLlm =
    Boolean((process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL) && (process.env.LLM_API_KEY || process.env.OPENAI_API_KEY)) &&
    process.env.NODE_ENV !== 'test' &&
    process.env.LOOBRARY_DISABLE_LLM !== '1';
  if (!hasLlm) return fallback;

  try {
    const client = getOpenAIClient();
    const t = resource.lendingTerms || {};
    const termBits = [
      t.free ? 'free to borrow' : null,
      t.deposit ? `deposit ${t.currency || '€'}${t.deposit}` : null,
      t.notes ? `lender notes: ${t.notes}` : null,
    ]
      .filter(Boolean)
      .join('; ');

    const prompt = [
      `Today is ${now.toISOString().slice(0, 10)} (Europe/Berlin).`,
      `Simulate a short negotiation between two personal AI agents ("Loob agents") for a community lending library.`,
      `Borrower's human: ${borrower.name}. Borrower's agent represents ${borrower.name}.`,
      `Lender's human: ${lender.name}. Lender's agent represents ${lender.name}.`,
      `Resource: "${resource.title}" (${resource.kind}). Description: ${resource.description || '—'}.`,
      `Lender's terms: ${termBits || 'no preset terms; agree something fair (free, swap or a hand in return)'}.`,
      `Location: ${resource.location?.label || 'agree between yourselves'}.`,
      `The agents should settle: a concrete pickup slot in the next 1–3 days (day + time window), a return deadline (in about a week), the cost/rental/exchange, and one practical condition.`,
      `Do not bind the humans: the last message from the lender's agent must say the proposed deal goes to both humans for confirmation.`,
      `Be brief: each message 1–2 short sentences (max 30 words). Each terms field max 18 words. Warm, practical, plain text, no markdown, no emoji.`,
      `Return ONLY raw JSON with this exact shape: {"terms":{"pickup":"...","returnBy":"...","cost":"...","exchange":"...","notes":"..."},"messages":[{"from":"borrower","text":"..."},{"from":"lender","text":"..."},{"from":"borrower","text":"..."},{"from":"lender","text":"..."}]}`,
    ].join('\n');

    const completion = await client.chat.completions.create(
      {
        model: getChatModel(),
        temperature: 0.5,
        max_tokens: 1600,
        messages: [
          {
            role: 'system',
            content:
              'You write concise, realistic agent-to-agent negotiation transcripts for a community resource-sharing app. Output raw JSON only.',
          },
          { role: 'user', content: prompt },
        ],
      },
      { timeout: 14000 }
    );

    const raw = completion.choices?.[0]?.message?.content || '';
    return normalizeDraft(parseJsonLoose(raw), fallback);
  } catch (err: any) {
    console.warn(
      '[loobrary] negotiation LLM unavailable, using local negotiator:',
      err?.message || err
    );
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

function findReusableNegotiation(resourceId: string, borrowerAgentId: string): Negotiation | null {
  const candidates = listNodes<Negotiation>('negotiation')
    .map((n) => n.data)
    .filter(
      (n) =>
        n.resourceId === resourceId &&
        n.borrowerAgentId === borrowerAgentId &&
        ACTIVE_NEGOTIATION_STATUSES.includes(n.status)
    )
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));

  for (const n of candidates) {
    try {
      const loan = getLoan(n.loanId);
      if (OPEN_LOAN_STATUSES.includes(loan.status)) return n;
    } catch {
      /* loan missing; ignore */
    }
  }
  return null;
}

export interface StartNegotiationInput {
  resourceId: string;
  borrowerAgentId: string;
}

export async function startNegotiation(
  input: StartNegotiationInput
): Promise<{ negotiation: Negotiation; loan: Loan }> {
  if (!input?.resourceId || !input?.borrowerAgentId) {
    throw new LoobError(400, 'invalid_body', 'resourceId and borrowerAgentId are required');
  }
  const resource = getResource(input.resourceId);
  const borrower = getAgent(input.borrowerAgentId);
  const lender = resource.owner;

  // Idempotent: double-clicking "Ask to borrow" reopens the same chat.
  const existing = findReusableNegotiation(resource.id, borrower.id);
  if (existing) return { negotiation: existing, loan: getLoan(existing.loanId) };

  const draft = await generateNegotiationDraft(resource, borrower, lender);
  const loan = requestLoan({ resourceId: resource.id, borrowerAgentId: borrower.id });

  const now = new Date();
  const createdAt = now.toISOString();
  const id = newId('neg');
  const messages: NegotiationMessage[] = draft.messages.map((m, i) => ({
    id: newId('nmsg'),
    at: new Date(now.getTime() + i * 1000).toISOString(),
    senderRole: m.from,
    senderAgentId: m.from === 'borrower' ? borrower.id : lender.id,
    text: m.text,
  }));

  const negotiation: Negotiation = {
    id,
    loanId: loan.id,
    resourceId: resource.id,
    resourceTitle: resource.title,
    resourceKind: resource.kind,
    borrowerAgentId: borrower.id,
    lenderAgentId: lender.id,
    borrowerName: borrower.name,
    lenderName: lender.name,
    status: 'awaiting_confirmation',
    terms: draft.terms,
    messages,
    borrowerConfirmed: false,
    lenderConfirmed: false,
    createdAt,
    updatedAt: createdAt,
  };

  putNode(id, 'negotiation', `negotiation: ${resource.title} (${borrower.name} ↔ ${lender.name})`, negotiation);
  addEdge(id, loan.id, 'ABOUT_LOAN');
  addEdge(id, resource.id, 'ABOUT_RESOURCE');
  addEdge(borrower.id, id, 'BORROWS_VIA');
  addEdge(lender.id, id, 'LENDS_VIA');
  appendEvent('negotiation.started', borrower.id, {
    negotiationId: id,
    loanId: loan.id,
    resourceId: resource.id,
    resourceTitle: resource.title,
    borrowerAgentId: borrower.id,
    lenderAgentId: lender.id,
    status: negotiation.status,
  });

  return { negotiation, loan };
}

export function getNegotiation(id: string): Negotiation {
  const node = listNodes<Negotiation>('negotiation').find((n) => n.id === id);
  if (!node) throw new LoobError(404, 'negotiation_not_found', `No negotiation ${id}`);
  return node.data;
}

export function listNegotiations(q: { agentId?: string } = {}): Negotiation[] {
  let items = listNodes<Negotiation>('negotiation').map((n) => n.data);
  if (q.agentId) {
    items = items.filter(
      (n) => n.borrowerAgentId === q.agentId || n.lenderAgentId === q.agentId
    );
  }
  items.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  return items;
}

function partyFor(neg: Negotiation, agentId: string): NegotiationParty {
  if (agentId === neg.borrowerAgentId) return 'borrower';
  if (agentId === neg.lenderAgentId) return 'lender';
  throw new LoobError(403, 'not_party', 'Not a party to this negotiation');
}

export interface ConfirmNegotiationResult {
  negotiation: Negotiation;
  loan: Loan;
  /** AI feedback for the HTTP layer: send the other side a nudge email. */
  awaitingAgentId?: string;
}

export function confirmNegotiation(id: string, agentId: string): ConfirmNegotiationResult {
  if (!agentId) throw new LoobError(400, 'invalid_body', 'agentId is required');
  const neg = getNegotiation(id);
  const agent = getAgent(agentId);
  const role = partyFor(neg, agent.id);

  if (neg.status === 'confirmed') {
    return { negotiation: neg, loan: getLoan(neg.loanId) };
  }
  if (neg.status === 'declined' || neg.status === 'cancelled') {
    throw new LoobError(409, 'invalid_state', `Negotiation is ${neg.status}`);
  }

  const now = nowIso();
  const patch: Partial<Negotiation> = {
    updatedAt: now,
    ...(role === 'borrower' ? { borrowerConfirmed: true } : { lenderConfirmed: true }),
  };
  const borrowerConfirmed = role === 'borrower' ? true : neg.borrowerConfirmed;
  const lenderConfirmed = role === 'lender' ? true : neg.lenderConfirmed;

  let loan = getLoan(neg.loanId);
  if (borrowerConfirmed && lenderConfirmed) {
    patch.status = 'confirmed';
    patch.confirmedAt = now;
    if (loan.status === 'requested') {
      loan = transitionLoan({
        loanId: loan.id,
        action: 'accept',
        actorAgentId: neg.lenderAgentId,
        note: 'Deal confirmed in Loob agent chat',
      });
    }
  } else {
    patch.status = 'awaiting_confirmation';
  }

  const updated = updateNodeData<Negotiation>(neg.id, patch).data;
  appendEvent(
    updated.status === 'confirmed' ? 'negotiation.confirmed' : 'negotiation.party_confirmed',
    agent.id,
    {
      negotiationId: updated.id,
      loanId: updated.loanId,
      resourceId: updated.resourceId,
      borrowerAgentId: updated.borrowerAgentId,
      lenderAgentId: updated.lenderAgentId,
      role,
      status: updated.status,
    }
  );

  const awaitingAgentId =
    updated.status === 'awaiting_confirmation'
      ? role === 'borrower'
        ? updated.lenderAgentId
        : updated.borrowerAgentId
      : undefined;

  return { negotiation: updated, loan, awaitingAgentId };
}

export function declineNegotiation(
  id: string,
  agentId: string,
  note?: string
): { negotiation: Negotiation; loan: Loan } {
  if (!agentId) throw new LoobError(400, 'invalid_body', 'agentId is required');
  const neg = getNegotiation(id);
  const agent = getAgent(agentId);
  const role = partyFor(neg, agent.id);

  if (neg.status === 'declined' || neg.status === 'cancelled') {
    return { negotiation: neg, loan: getLoan(neg.loanId) };
  }
  if (neg.status === 'confirmed') {
    throw new LoobError(409, 'invalid_state', 'This deal is already confirmed');
  }

  const now = nowIso();
  let loan = getLoan(neg.loanId);
  if (loan.status === 'requested' || loan.status === 'accepted') {
    loan = transitionLoan({
      loanId: loan.id,
      action: 'cancel',
      actorAgentId: agent.id,
      note: cleanText(note, 240) || 'Declined in Loob agent chat',
    });
  }
  const updated = updateNodeData<Negotiation>(neg.id, {
    status: 'declined',
    declinedAt: now,
    updatedAt: now,
  }).data;
  appendEvent('negotiation.declined', agent.id, {
    negotiationId: updated.id,
    loanId: updated.loanId,
    resourceId: updated.resourceId,
    borrowerAgentId: updated.borrowerAgentId,
    lenderAgentId: updated.lenderAgentId,
    role,
  });
  return { negotiation: updated, loan };
}
