// Loobrary Graph — agent-to-agent loan negotiation
//
// Clicking "Ask to borrow" starts a conversation between the borrower's Loob
// agent and the lender's Loob agent. The agents agree the practical shape of the
// deal (pickup time, return, cost/exchange, conditions). They cannot bind their
// humans: the result is a proposal that both people confirm (in the chat or via
// the email nudge). Only then does the graph loan move from requested to
// accepted. This mirrors the intent/negotiation/opportunity pattern from Index
// Network, with the transcript visible to both owners. Each agent speaks in the
// voice of its owner's current Loob companion (Logis, Harmoni, Scout, …) and
// uses Index-style interaction verbs (propose / counter / accept / confirm).

import crypto from 'node:crypto';
import { addEdge, appendEvent, listNodes, putNode, updateNodeData } from './db';
import { assertBorrowerMeetsTrust, getAgent, getLoan, getResource, requestLoan, transitionLoan } from './engine';
import { getChatModel, getOpenAIClient } from '../openai-client';
import { baseLoobCompanion, getCompanionById, type CompanionData } from '../companions';
import {
  formatOwnerContextForPrompt,
  loadAgentOwnerContext,
  memoryQueryForResource,
  type AgentOwnerContext,
} from './companionMemory';
import {
  LoobError,
  type Agent,
  type Loan,
  type LoanStatus,
  type Negotiation,
  type NegotiationMessage,
  type NegotiationMessageAction,
  type NegotiationParty,
  type NegotiationTerms,
  type Resource,
} from './types';

export interface NegotiationDraftContext {
  borrowerCompanionId: string;
  lenderCompanionId: string;
  borrowerMemoryCount: number;
  lenderMemoryCount: number;
}

export interface NegotiationDraft {
  terms: NegotiationTerms;
  messages: {
    from: NegotiationParty;
    action: NegotiationMessageAction;
    text: string;
  }[];
  context?: NegotiationDraftContext;
}

const MESSAGE_ACTIONS: NegotiationMessageAction[] = [
  'propose',
  'counter',
  'accept',
  'decline',
  'confirm',
];

/** The companion persona that speaks for an agent, with a safe base fallback. */
export function companionForAgent(agent: Agent): CompanionData {
  return getCompanionById(agent.companionId) || baseLoobCompanion;
}

/** Pull the compact Voice line out of a companion's chat prompt. */
function companionVoice(companion: CompanionData): string {
  const match = companion.systemPrompt.match(/Voice:\s*([^\n]+)/i);
  if (match) return match[1].trim();
  return companion.description;
}

function defaultActionFor(index: number, total: number): NegotiationMessageAction {
  if (index === 0) return 'propose';
  if (index === total - 1) return 'confirm';
  if (index === total - 2) return 'accept';
  return 'counter';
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
  now = new Date(),
  companions?: { borrower?: CompanionData; lender?: CompanionData }
): NegotiationDraft {
  const pickupDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const returnDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const pickup = `${dayLabel(pickupDate)}, evening (18:00–19:00)`;
  const returnBy = `Within 7 days, by ${dayLabel(returnDate)}`;

  const terms = resource.lendingTerms || {};
  const currency = terms.currency || '€';
  let cost: string;
  if (terms.free) {
    cost = 'Free, no rental fee';
  } else if (terms.deposit && terms.deposit > 0) {
    cost = `${currency}${terms.deposit} refundable deposit; returned when the lender confirms receipt`;
  } else if (terms.notes) {
    cost = terms.notes;
  } else {
    cost = 'No set fee; open to a fair exchange or a hand in return';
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
  // Keep companion resolution here so the local fallback still exercises the
  // same persona wiring, but the messages themselves read like natural DMs —
  // the UI labels which companion is speaking, so repeating it in every turn
  // was just noise.
  const borrowerCompanion = companions?.borrower || companionForAgent(borrower);
  const lenderCompanion = companions?.lender || companionForAgent(lender);
  void borrowerCompanion;
  void lenderCompanion;

  const messages: {
    from: NegotiationParty;
    action: NegotiationMessageAction;
    text: string;
  }[] = [
    {
      from: 'borrower',
      action: 'propose',
      text: `Hi ${lender.name}, ${borrower.name} would love to borrow “${title}” from you${description}. Is it available, and what pickup time and terms work for you?`,
    },
    {
      from: 'lender',
      action: 'counter',
      text: `Yes, “${title}” is available. Terms: ${cost}. Pickup works ${pickup}${location}; return ${returnBy}. Does that suit ${borrower.name}?`,
    },
    {
      from: 'borrower',
      action: 'accept',
      text: `That works for ${borrower.name}. Pickup ${pickup}${location}. We agree to: ${cost}; return ${returnBy}; ${notes}${
        exchange ? ` Exchange: ${exchange}.` : ''
      }`,
    },
    {
      from: 'lender',
      action: 'confirm',
      text: `Agreed. I'm sending this proposed deal to ${lender.name} for a final nod, and ${borrower.name}'s side will confirm too. Once both humans confirm, the loan is locked in and you'll get the handover details.`,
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

function normalizeDraft(
  parsed: any,
  fallback: NegotiationDraft,
  personas?: Record<NegotiationParty, { companion: CompanionData; human: Agent }>
): NegotiationDraft {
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
  const messages: NegotiationDraft['messages'] = [];
  for (const m of rawMessages) {
    const from = m?.from === 'lender' ? 'lender' : m?.from === 'borrower' ? 'borrower' : null;
    let text = cleanText(m?.text, 600);
    if (from && text) {
      // Speaker identity comes from the transcript label, not the message
      // text. Strip any self-intro prefix the model still emits so a persona
      // never reads as "Logis here — Lena's Loob agent: Logis here…".
      const identity = personas?.[from];
      if (identity) {
        const name = identity.companion.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const human = identity.human.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const intro = new RegExp(
          `^(?:hi[,!.]?\\s*)?(?:i(?:'m| am)\\s+)?${name}(?:\\s+here)?(?:\\s*[,:—–-]\\s*(?:speaking\\s+for|${human}'s\\s+loob\\s+agent|on\\s+behalf\\s+of)[^:—–-]*[:—–-]?\\s*|\\s*[:—–-]\\s*)+`,
          'i'
        );
        text = text.replace(intro, '').trim();
      }
      const action = MESSAGE_ACTIONS.includes(m?.action)
        ? (m.action as NegotiationMessageAction)
        : defaultActionFor(messages.length, Math.max(rawMessages.length, 4));
      messages.push({ from, action, text });
    }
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
  const baseCompanions = {
    borrower: companionForAgent(borrower),
    lender: companionForAgent(lender),
  };
  const baseFallback = defaultNegotiationDraft(resource, borrower, lender, now, baseCompanions);

  const hasLlm =
    Boolean((process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL) && (process.env.LLM_API_KEY || process.env.OPENAI_API_KEY)) &&
    process.env.NODE_ENV !== 'test' &&
    process.env.LOOBRARY_DISABLE_LLM !== '1';
  if (!hasLlm) return baseFallback;

  // The prompt is grounded in each human's chosen companion and the private
  // notes in their Memory Bank. A missing DB or empty bank must not sink the chat.
  const memoryQuery = memoryQueryForResource(resource);
  let borrowerContext: AgentOwnerContext = {
    companion: baseCompanions.borrower,
    companionId: baseCompanions.borrower.id,
    memories: [],
  };
  let lenderContext: AgentOwnerContext = {
    companion: baseCompanions.lender,
    companionId: baseCompanions.lender.id,
    memories: [],
  };
  try {
    [borrowerContext, lenderContext] = await Promise.all([
      loadAgentOwnerContext(borrower, memoryQuery),
      loadAgentOwnerContext(lender, memoryQuery),
    ]);
  } catch (err: any) {
    console.warn(
      '[loobrary] companion memory unavailable, continuing without it:',
      err?.message || err
    );
  }

  const borrowerCompanion = borrowerContext.companion;
  const lenderCompanion = lenderContext.companion;
  const fallback = defaultNegotiationDraft(resource, borrower, lender, now, {
    borrower: borrowerCompanion,
    lender: lenderCompanion,
  });
  const draftContext: NegotiationDraftContext = {
    borrowerCompanionId: borrowerCompanion.id,
    lenderCompanionId: lenderCompanion.id,
    borrowerMemoryCount: borrowerContext.memories.length,
    lenderMemoryCount: lenderContext.memories.length,
  };

  try {
    const client = getOpenAIClient();
    const t = resource.lendingTerms || {};
    const persona = (companion: CompanionData, human: Agent) =>
      [
        `${human.name}'s Loob agent speaks as ${companion.name}, ${companion.role}.`,
        companion.description,
        `Traits: ${companion.traits.join(', ')}.`,
        `Voice: ${companionVoice(companion)}`,
        `It represents ${human.name}'s interests and speaks on ${human.name}'s behalf (never as a generic assistant).`,
      ].join(' ');
    const termBits = [
      t.free ? 'free to borrow' : null,
      t.deposit ? `deposit ${t.currency || '€'}${t.deposit}` : null,
      t.notes ? `lender notes: ${t.notes}` : null,
    ]
      .filter(Boolean)
      .join('; ');

    const borrowerKnowledge = formatOwnerContextForPrompt(borrower, borrowerContext);
    const lenderKnowledge = formatOwnerContextForPrompt(lender, lenderContext);
    const hasMemories = borrowerContext.memories.length + lenderContext.memories.length > 0;

    const prompt = [
      `Today is ${now.toISOString().slice(0, 10)} (Europe/Berlin).`,
      `Simulate a short agent-to-agent conversation (like an Index Network interaction log) between two personal AI agents ("Loob agents") for a community lending library.`,
      `Each turn is a first-person message from one agent on its human's behalf. Make it read like a real reply from that companion: warm, specific and in character, not a telegraphic action list. The action verb is metadata outside the message, so do NOT start the message text with words like "Propose:", "Counter:" or "Accept:".`,
      `Each turn gets a speaker label added by the app from its "from" field, so never name yourself, your human, or the fact that you are an agent. Do not start every message with an introduction; write only what that companion would actually say next.`,
      `Borrower side: ${persona(borrowerCompanion, borrower)}`,
      `Lender side: ${persona(lenderCompanion, lender)}`,
      `What ${borrower.name}'s companion ${borrowerCompanion.name} knows about ${borrower.name} (private Memory Bank notes and profile; use only what is relevant, never quote them as notes, never mention "memory" or "Memory Bank", never invent beyond them):\n${borrowerKnowledge}`,
      `What ${lender.name}'s companion ${lenderCompanion.name} knows about ${lender.name} (private Memory Bank notes and profile, same rules):\n${lenderKnowledge}`,
      hasMemories
        ? `Let the transcript show that each side is speaking from its companion's knowledge of its human. Ground at least one relevant detail per side in those notes when they bear on this deal (for example a preference, constraint, habit, skill or context the companion knows); if none of the notes are relevant, stay practical and do not force them. This is what makes the log read like Index Network's profile interactions rather than a generic negotiation.`
        : `No Memory Bank notes are available for this deal; rely on the profiles and the resource details, and do not invent personal facts.`,
      `Resource: "${resource.title}" (${resource.kind}). Description: ${resource.description || 'no description given'}.`,
      `Lender's terms: ${termBits || 'no preset terms; agree something fair (free, swap or a hand in return)'}.`,
      `Location: ${resource.location?.label || 'agree between yourselves'}.`,
      `The agents should settle: a concrete pickup slot in the next 1–3 days (day + time window), a return deadline (in about a week), the cost/rental/exchange, and one practical condition.`,
      `Keep each companion's personality recognizable in word choice and emphasis (Logis plans, Harmoni warms the tone, Scout compares, Civis weighs fairness, Nexus connects, Ash focuses on people, Loob coordinates), without turning the exchange into small talk or roleplay.`,
      `Do not bind the humans: the last message from the lender's agent must say the proposed deal goes to both humans for confirmation.`,
      `Be brief: each message 1–2 natural sentences (max 40 words). Each terms field max 18 words. Plain text, no markdown, no emoji.`,
      `Return ONLY raw JSON with this exact shape: {"terms":{"pickup":"...","returnBy":"...","cost":"...","exchange":"...","notes":"..."},"messages":[{"from":"borrower","action":"propose","text":"..."},{"from":"lender","action":"counter","text":"..."},{"from":"borrower","action":"accept","text":"..."},{"from":"lender","action":"confirm","text":"..."}]}`,
    ].join('\n');

    const completion = await client.chat.completions.create(
      {
        model: getChatModel(),
        temperature: 0.65,
        max_tokens: 4096,
        messages: [
          {
            role: 'system',
            content:
              'You write concise, in-character agent-to-agent negotiation transcripts for a community resource-sharing app. Each speaker knows its own human through private notes; use them naturally and discreetly. Output raw JSON only, with no analysis or markdown.',
          },
          { role: 'user', content: prompt },
        ],
      },
      { timeout: 14000 }
    );

    const raw = completion.choices?.[0]?.message?.content || '';
    return {
      ...normalizeDraft(parseJsonLoose(raw), fallback, {
        borrower: { companion: borrowerCompanion, human: borrower },
        lender: { companion: lenderCompanion, human: lender },
      }),
      context: draftContext,
    };
  } catch (err: any) {
    console.warn(
      '[loobrary] negotiation LLM unavailable, using local negotiator:',
      err?.message || err
    );
    return { ...fallback, context: draftContext };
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
  assertBorrowerMeetsTrust(resource, borrower.id);

  // Idempotent: double-clicking "Ask to borrow" reopens the same chat.
  const existing = findReusableNegotiation(resource.id, borrower.id);
  if (existing) return { negotiation: existing, loan: getLoan(existing.loanId) };

  // Example listings belong to seed characters, not real people: never start a
  // new deal (or spend a model call) on one. Existing deals above stay open.
  if (resource.example) {
    throw new LoobError(
      409,
      'example_listing',
      'This is an example listing, not a real neighbour, so it cannot be borrowed. Share something of your own instead.'
    );
  }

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
    action: m.action,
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
    borrowerCompanionId: draft.context?.borrowerCompanionId || borrower.companionId,
    lenderCompanionId: draft.context?.lenderCompanionId || lender.companionId,
    borrowerMemoryCount: draft.context?.borrowerMemoryCount ?? 0,
    lenderMemoryCount: draft.context?.lenderMemoryCount ?? 0,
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
    borrowerCompanionId: negotiation.borrowerCompanionId,
    lenderCompanionId: negotiation.lenderCompanionId,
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
      borrowerCompanionId: updated.borrowerCompanionId,
      lenderCompanionId: updated.lenderCompanionId,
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
