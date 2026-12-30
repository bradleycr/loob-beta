// Loobrary Graph — domain engine
//
// Every headless surface (REST API under /api/loobrary and the MCP server in
// mcp/loobrary-server.ts) calls into these functions. No UI assumptions.

import crypto from 'node:crypto';
import {
  addEdge,
  appendEvent,
  countNodes,
  getNode,
  listEvents,
  listNodes,
  neighbors,
  putNode,
  updateNodeData,
  verifyLedger,
  eventCount,
  type GraphNode,
} from './db';
import {
  BASE_XP,
  computeAgentTrust,
  LEVELS,
  levelForXp,
  PAIR_WINDOW_DAYS,
  type TrustSummary,
} from './trust';
import {
  companionFeedXp,
  computeCompanionTrust,
  type CompanionTrustSummary,
} from './companionTrust';
import { isExampleResource, isHiddenAgent, isHiddenResource } from './demoListings';
import {
  LoobError,
  type Agent,
  type BusinessInfo,
  type Community,
  type GeoPoint,
  type Intent,
  type IntentKind,
  type LendingTerms,
  type Loan,
  type LoanAction,
  type LoanStatus,
  type Match,
  type Nudge,
  type Proof,
  type Resource,
  type ResourceKind,
  type TimelineEntry,
} from './types';

const RESOURCE_KINDS: ResourceKind[] = ['item', 'space', 'skill'];
const INTENT_KINDS: IntentKind[] = ['need', 'offer', 'open_to'];
const OPEN_LOAN_STATUSES: LoanStatus[] = [
  'requested',
  'accepted',
  'active',
  'returned_pending',
];

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function slug(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function uniq(arr: string[]): string[] {
  return Array.from(new Set(arr.filter(Boolean)));
}

function normTags(tags?: string[]): string[] {
  return uniq((tags || []).map(slug).filter(Boolean));
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'for', 'with', 'without', 'need', 'needs', 'needed',
  'looking', 'want', 'wanted', 'have', 'has', 'any', 'some', 'somebody', 'someone',
  'can', 'could', 'would', 'like', 'to', 'of', 'in', 'on', 'at', 'my', 'our', 'your',
  'is', 'are', 'be', 'it', 'this', 'that', 'from', 'by', 'we', 'i', 'you', 'me',
]);

function tokens(text: string): string[] {
  return uniq(
    (text || '')
      .toLowerCase()
      .split(/[^a-z0-9äöüß]+/i)
      .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
  );
}

// ---------------------------------------------------------------------------
// Communities
// ---------------------------------------------------------------------------

export interface RegisterCommunityInput {
  id?: string;
  name: string;
  description?: string;
  location?: GeoPoint;
  loobricateId?: string;
}

export function registerCommunity(input: RegisterCommunityInput): Community {
  if (!input?.name?.trim()) throw new LoobError(400, 'invalid_name', 'Community name is required');
  let id = input.id;
  if (!id && input.loobricateId) {
    const existing = listNodes<Community>('community').find(
      (n) => n.data.loobricateId === input.loobricateId
    );
    if (existing) id = existing.id;
  }
  id = id || newId('com');
  const node = getNode<Community>(id);
  const data: Community = {
    id,
    name: input.name.trim(),
    description: input.description ?? node?.data.description,
    location: input.location ?? node?.data.location,
    loobricateId: input.loobricateId ?? node?.data.loobricateId,
    createdAt: node?.data.createdAt || nowIso(),
  };
  putNode(id, 'community', data.name, data);
  if (!node) appendEvent('community.registered', null, { communityId: id, name: data.name });
  return data;
}

export function getCommunity(id: string): Community {
  const n = getNode<Community>(id);
  if (!n || n.kind !== 'community') throw new LoobError(404, 'community_not_found', `No community ${id}`);
  return n.data;
}

export function listCommunities(): Community[] {
  return listNodes<Community>('community').map((n) => n.data);
}

// ---------------------------------------------------------------------------
// Agents ("the Pokémon"): one per person, or one per business
// ---------------------------------------------------------------------------

export interface RegisterAgentInput {
  id?: string;
  ownerId: string;
  name: string;
  kind?: 'person' | 'business';
  description?: string;
  companionId?: string;
  communityId?: string;
}

export function registerAgent(input: RegisterAgentInput): Agent {
  if (!input?.ownerId?.trim()) throw new LoobError(400, 'invalid_owner', 'ownerId is required');
  if (!input?.name?.trim()) throw new LoobError(400, 'invalid_name', 'Agent name is required');
  const id = input.id || newId('agt');
  const existing = getNode<Agent>(id);
  if (input.communityId) getCommunity(input.communityId); // validates
  const data: Agent = {
    id,
    kind: input.kind === 'business' ? 'business' : 'person',
    ownerId: input.ownerId.trim(),
    name: input.name.trim(),
    description: input.description ?? existing?.data.description,
    companionId: input.companionId ?? existing?.data.companionId,
    communityId: input.communityId ?? existing?.data.communityId,
    createdAt: existing?.data.createdAt || nowIso(),
  };
  putNode(id, 'agent', data.name, data);
  if (data.communityId) addEdge(id, data.communityId, 'MEMBER_OF');
  if (!existing) appendEvent('agent.registered', id, { agentId: id, ownerId: data.ownerId, kind: data.kind });
  return data;
}

export function getAgent(id: string): Agent {
  const n = getNode<Agent>(id);
  if (!n || n.kind !== 'agent') throw new LoobError(404, 'agent_not_found', `No agent ${id}`);
  return n.data;
}

export function findAgentByOwner(ownerId: string): Agent | null {
  const n = listNodes<Agent>('agent').find((x) => x.data.ownerId === ownerId);
  return n ? n.data : null;
}

export function listAgents(communityId?: string): Agent[] {
  // Test actors (QA, smoke) are never listed as people.
  const agents = listNodes<Agent>('agent').map((n) => n.data).filter((a) => !isHiddenAgent(a));
  if (!communityId) return agents;
  const memberIds = new Set(neighbors(communityId, 'MEMBER_OF', 'in').map((n) => n.id));
  return agents.filter((a) => a.communityId === communityId || memberIds.has(a.id));
}

// ---------------------------------------------------------------------------
// Resources: gear, spaces and skills offered to the community
// ---------------------------------------------------------------------------

export interface OfferResourceInput {
  agentId: string;
  kind: ResourceKind;
  title: string;
  description?: string;
  category?: string;
  tags?: string[];
  communityId?: string;
  location?: GeoPoint;
  availability?: 'available' | 'on_request' | 'unavailable';
  lendingTerms?: LendingTerms;
  business?: BusinessInfo;
  photos?: string[];
  houseGear?: boolean;
  minTrustLevel?: number;
}

export function offerResource(input: OfferResourceInput): Resource & { owner: Agent } {
  const owner = getAgent(input.agentId);
  // Legacy "service" listings fold into skill; the public taxonomy is three kinds.
  const kind = input.kind === 'service' ? 'skill' : input.kind;
  if (!RESOURCE_KINDS.includes(kind)) {
    throw new LoobError(400, 'invalid_kind', `kind must be one of ${RESOURCE_KINDS.join(', ')}`);
  }
  if (!input.title?.trim()) throw new LoobError(400, 'invalid_title', 'title is required');
  const communityId = input.communityId ?? owner.communityId;
  if (communityId) getCommunity(communityId);
  const now = nowIso();
  const id = newId('res');
  const tags = normTags([...(input.tags || []), kind, input.category || '']);
  const data: Resource = {
    id,
    kind,
    title: input.title.trim(),
    description: (input.description || '').trim(),
    category: input.category?.trim() || undefined,
    tags,
    communityId,
    ownerAgentId: owner.id,
    location: input.location,
    availability: input.availability || 'available',
    lendingTerms: input.lendingTerms,
    business: input.business,
    photos: input.photos,
    houseGear: input.houseGear ? true : undefined,
    minTrustLevel: normalizeMinTrustLevel(input.minTrustLevel),
    createdAt: now,
    updatedAt: now,
  };
  putNode(id, 'resource', data.title, data);
  addEdge(owner.id, id, 'OWNS');
  if (communityId) addEdge(id, communityId, 'IN_COMMUNITY');
  for (const t of tags) {
    const tagId = `tag:${t}`;
    if (!getNode(tagId)) putNode(tagId, 'tag', t, { tag: t });
    addEdge(id, tagId, 'HAS_TAG');
  }
  appendEvent('resource.offered', owner.id, {
    resourceId: id,
    agentId: owner.id,
    kind: data.kind,
    title: data.title,
    communityId,
    tags,
    business: Boolean(data.business),
  });
  return { ...data, owner };
}

export interface ListResourcesQuery {
  kind?: ResourceKind;
  tag?: string;
  communityId?: string;
  agentId?: string;
  q?: string;
  business?: boolean;
  available?: boolean;
  limit?: number;
  offset?: number;
}

export function listResources(
  q: ListResourcesQuery = {}
): (Resource & { owner?: Agent; example: boolean })[] {
  // Drill listings are hidden everywhere (reversibly, see demoListings.ts).
  let items = listNodes<Resource>('resource').map((n) => n.data).filter((r) => !isHiddenResource(r));
  if (q.kind) items = items.filter((r) => r.kind === q.kind);
  if (q.tag) {
    const t = slug(q.tag);
    items = items.filter((r) => r.tags.includes(t));
  }
  if (q.communityId) items = items.filter((r) => r.communityId === q.communityId);
  if (q.agentId) items = items.filter((r) => r.ownerAgentId === q.agentId);
  if (q.business) items = items.filter((r) => Boolean(r.business && r.business.name));
  if (q.available) items = items.filter((r) => r.availability !== 'unavailable');
  if (q.q) {
    const toks = tokens(q.q);
    items = items.filter((r) => {
      const hay = `${r.title} ${r.description} ${r.category || ''} ${r.tags.join(' ')} ${r.business?.name || ''}`.toLowerCase();
      return toks.length === 0 ? hay.includes(q.q!.toLowerCase()) : toks.some((t) => hay.includes(t));
    });
  }
  items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const offset = q.offset || 0;
  const limit = Math.min(Math.max(q.limit || 50, 1), 200);
  return items.slice(offset, offset + limit).map((r) => {
    const ownerNode = getNode<Agent>(r.ownerAgentId);
    // Seed-character listings are examples of how sharing works, flagged here
    // on the server by exact seed agent id.
    return { ...r, owner: ownerNode?.data, example: isExampleResource(r) };
  });
}

/**
 * How many resources sit on each community's shelf, keyed by community id.
 * Counts every resource, not just the first page, so a shelf card and the
 * shelf itself never disagree once the graph outgrows one page.
 */
export function countResourcesByCommunity(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const n of listNodes<Resource>('resource')) {
    if (isHiddenResource(n.data)) continue;
    const cid = n.data.communityId;
    if (!cid) continue;
    counts[cid] = (counts[cid] || 0) + 1;
  }
  return counts;
}

export function getResource(id: string): Resource & { owner: Agent; ownerTrust: TrustSummary; example: boolean } {
  const n = getNode<Resource>(id);
  if (!n || n.kind !== 'resource' || isHiddenResource(n.data)) {
    throw new LoobError(404, 'resource_not_found', `No resource ${id}`);
  }
  const owner = getAgent(n.data.ownerAgentId);
  return { ...n.data, owner, ownerTrust: getAgentTrust(owner.id), example: isExampleResource(n.data) };
}

/** Update availability / fields of a resource (owner only). */
export function updateResource(
  resourceId: string,
  actorAgentId: string,
  patch: Partial<Pick<Resource, 'title' | 'description' | 'tags' | 'availability' | 'lendingTerms' | 'location' | 'category' | 'photos'>>
): Resource {
  const n = getNode<Resource>(resourceId);
  if (!n || n.kind !== 'resource' || isHiddenResource(n.data)) throw new LoobError(404, 'resource_not_found', `No resource ${resourceId}`);
  if (n.data.ownerAgentId !== actorAgentId) {
    throw new LoobError(403, 'not_owner', 'Only the owning agent can edit this resource');
  }
  const patchData: any = { ...patch, updatedAt: nowIso() };
  if (patch.tags) patchData.tags = normTags([...(patch.tags || []), n.data.kind, patch.category || n.data.category || '']);
  const node = updateNodeData<Resource>(resourceId, patchData);
  if (patch.tags) {
    // refresh tag edges
    for (const t of node.data.tags) {
      const tagId = `tag:${t}`;
      if (!getNode(tagId)) putNode(tagId, 'tag', t, { tag: t });
      addEdge(resourceId, tagId, 'HAS_TAG');
    }
  }
  return node.data;
}

/** Internal/system write used when generating missing cover art for a resource. */
export function setResourcePhotos(resourceId: string, photos: string[]): Resource {
  const n = getNode<Resource>(resourceId);
  if (!n || n.kind !== 'resource') {
    throw new LoobError(404, 'resource_not_found', `No resource ${resourceId}`);
  }
  const node = updateNodeData<Resource>(resourceId, {
    photos: photos.slice(0, 5),
    updatedAt: nowIso(),
  });
  return node.data;
}

// ---------------------------------------------------------------------------
// Intents: needs, offers, open-to (index.network-style declarative matching)
// ---------------------------------------------------------------------------

export interface ExpressIntentInput {
  agentId: string;
  kind: IntentKind;
  text: string;
  tags?: string[];
  category?: string;
  communityId?: string;
}

export function expressIntent(input: ExpressIntentInput): Intent {
  const agent = getAgent(input.agentId);
  if (!INTENT_KINDS.includes(input.kind)) {
    throw new LoobError(400, 'invalid_kind', `kind must be one of ${INTENT_KINDS.join(', ')}`);
  }
  if (!input.text?.trim()) throw new LoobError(400, 'invalid_text', 'text is required');
  const communityId = input.communityId ?? agent.communityId;
  const id = newId('int');
  const data: Intent = {
    id,
    agentId: agent.id,
    kind: input.kind,
    text: input.text.trim(),
    tags: normTags([...(input.tags || []), input.category || '']),
    category: input.category?.trim() || undefined,
    communityId,
    active: true,
    createdAt: nowIso(),
  };
  putNode(id, 'intent', `${data.kind}: ${data.text.slice(0, 60)}`, data);
  addEdge(agent.id, id, 'EXPRESSES');
  for (const t of data.tags) {
    const tagId = `tag:${t}`;
    if (!getNode(tagId)) putNode(tagId, 'tag', t, { tag: t });
    addEdge(id, tagId, 'HAS_TAG');
  }
  appendEvent('intent.expressed', agent.id, {
    intentId: id,
    agentId: agent.id,
    kind: data.kind,
    communityId,
    tags: data.tags,
  });
  return data;
}

export function getIntent(id: string): Intent {
  const n = getNode<Intent>(id);
  if (!n || n.kind !== 'intent') throw new LoobError(404, 'intent_not_found', `No intent ${id}`);
  return n.data;
}

export function listIntents(q: { kind?: IntentKind; communityId?: string; agentId?: string } = {}): Intent[] {
  return listNodes<Intent>('intent')
    .map((n) => n.data)
    .filter((i) => i.active && (!q.kind || i.kind === q.kind) && (!q.communityId || i.communityId === q.communityId) && (!q.agentId || i.agentId === q.agentId));
}

function scoreOverlap(
  sourceText: string,
  sourceTags: string[],
  sourceCategory: string | undefined,
  sourceCommunityId: string | undefined,
  targetText: string,
  targetTags: string[],
  targetCategory: string | undefined,
  targetCommunityId: string | undefined
): { score: number; why: string[] } {
  const why: string[] = [];
  let score = 0;
  const sharedTags = sourceTags.filter((t) => targetTags.includes(t));
  if (sharedTags.length) {
    score += sharedTags.length * 3;
    why.push(`tags: ${sharedTags.join(', ')}`);
  }
  if (sourceCategory && targetCategory && slug(sourceCategory) === slug(targetCategory)) {
    score += 2;
    why.push(`category: ${targetCategory}`);
  }
  const st = tokens(sourceText);
  const tt = new Set(tokens(targetText));
  const shared = st.filter((t) => tt.has(t));
  if (shared.length) {
    const s = Math.min(shared.length, 6);
    score += s;
    why.push(`mentions: ${shared.slice(0, 6).join(', ')}`);
  }
  if (sourceCommunityId && targetCommunityId && sourceCommunityId === targetCommunityId) {
    score += 1.5;
    why.push('same community');
  }
  return { score, why };
}

export function findMatches(
  intentId: string,
  opts: { limit?: number } = {}
): { intent: Intent; matches: Match[] } {
  const intent = getIntent(intentId);
  const intentAgent = getAgent(intent.agentId);
  const limit = Math.min(Math.max(opts.limit || 10, 1), 50);
  const matches: Match[] = [];

  if (intent.kind === 'need') {
    for (const node of listNodes<Resource>('resource')) {
      const r = node.data;
      if (isHiddenResource(r)) continue;
      const owner = getNode<Agent>(r.ownerAgentId)?.data;
      if (!owner) continue;
      if (owner.id === intent.agentId) continue;
      if (owner.ownerId === intentAgent.ownerId) continue;
      const { score, why } = scoreOverlap(
        intent.text, intent.tags, intent.category, intent.communityId,
        `${r.title} ${r.description}`, r.tags, r.category, r.communityId
      );
      if (score <= 0) continue;
      if (r.availability === 'unavailable') {
        why.push('currently unavailable');
      }
      matches.push({ score, why, resource: { ...r, owner } as any, agent: owner });
    }
  } else {
    // offer / open_to: find other agents' needs
    for (const node of listNodes<Intent>('intent')) {
      const other = node.data;
      if (other.kind !== 'need' || !other.active || other.agentId === intent.agentId) continue;
      const otherAgent = getNode<Agent>(other.agentId)?.data;
      if (!otherAgent || otherAgent.ownerId === intentAgent.ownerId) continue;
      const { score, why } = scoreOverlap(
        `${intent.text} ${intent.tags.join(' ')}`, intent.tags, intent.category, intent.communityId,
        other.text, other.tags, other.category, other.communityId
      );
      if (score <= 0) continue;
      matches.push({ score, why, intent: other, agent: otherAgent });
    }
  }
  matches.sort((a, b) => b.score - a.score);
  return { intent, matches: matches.slice(0, limit) };
}

// ---------------------------------------------------------------------------
// Loans: the verified exchange that produces trust
// ---------------------------------------------------------------------------

export interface RequestLoanInput {
  resourceId: string;
  borrowerAgentId: string;
  note?: string;
}

export function requestLoan(input: RequestLoanInput): Loan {
  const res = getNode<Resource>(input.resourceId);
  if (!res || res.kind !== 'resource' || isHiddenResource(res.data)) {
    throw new LoobError(404, 'resource_not_found', `No resource ${input.resourceId}`);
  }
  // An example listing belongs to a seed character, not a real neighbour: a
  // loan against it would wait forever for somebody who does not exist.
  if (isExampleResource(res.data)) {
    throw new LoobError(
      409,
      'example_listing',
      'This is an example listing, not a real neighbour, so it cannot be borrowed. Share something of your own instead.'
    );
  }
  const borrower = getAgent(input.borrowerAgentId);
  const lender = getAgent(res.data.ownerAgentId);
  if (lender.id === borrower.id) {
    throw new LoobError(400, 'self_loan', 'You cannot borrow your own resource');
  }
  if (lender.ownerId === borrower.ownerId) {
    throw new LoobError(400, 'same_owner_loan', 'Your own agents cannot borrow from each other; that would not earn trust');
  }
  if (res.data.availability === 'unavailable') {
    throw new LoobError(409, 'unavailable', 'Resource is marked unavailable');
  }
  assertBorrowerMeetsTrust(res.data, borrower.id);
  const open = listNodes<Loan>('loan')
    .map((n) => n.data)
    .find((l) => l.resourceId === input.resourceId && OPEN_LOAN_STATUSES.includes(l.status));
  if (open) {
    throw new LoobError(409, 'already_on_loan', `Resource already has an open loan (${open.status})`);
  }
  const id = newId('loan');
  const now = nowIso();
  const data: Loan = {
    id,
    resourceId: res.id,
    resourceTitle: res.data.title,
    resourceKind: res.data.kind,
    lenderAgentId: lender.id,
    borrowerAgentId: borrower.id,
    status: 'requested',
    note: input.note,
    timeline: [{ at: now, actorAgentId: borrower.id, action: 'request', note: input.note }],
    createdAt: now,
    updatedAt: now,
  };
  putNode(id, 'loan', `loan: ${res.data.title} (${borrower.name} ← ${lender.name})`, data);
  addEdge(id, res.id, 'FOR_RESOURCE');
  addEdge(borrower.id, id, 'REQUESTS');
  addEdge(lender.id, id, 'LENDS');
  appendEvent('loan.requested', borrower.id, {
    loanId: id,
    resourceId: res.id,
    resourceTitle: res.data.title,
    resourceKind: res.data.kind,
    lenderAgentId: lender.id,
    borrowerAgentId: borrower.id,
  });
  return data;
}

export function getLoan(id: string): Loan {
  const n = getNode<Loan>(id);
  if (!n || n.kind !== 'loan') throw new LoobError(404, 'loan_not_found', `No loan ${id}`);
  return n.data;
}

export function listLoans(q: { agentId?: string; status?: LoanStatus; resourceId?: string } = {}): Loan[] {
  return listNodes<Loan>('loan')
    .map((n) => n.data)
    .filter(
      (l) =>
        (!q.agentId || l.lenderAgentId === q.agentId || l.borrowerAgentId === q.agentId) &&
        (!q.status || l.status === q.status) &&
        (!q.resourceId || l.resourceId === q.resourceId)
    )
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

const TRANSITIONS: Record<
  LoanAction,
  { from: LoanStatus[]; to: LoanStatus; actor: 'lender' | 'borrower' | 'either' }
> = {
  accept: { from: ['requested'], to: 'accepted', actor: 'lender' },
  decline: { from: ['requested'], to: 'declined', actor: 'lender' },
  cancel: { from: ['requested', 'accepted'], to: 'cancelled', actor: 'either' },
  handover: { from: ['accepted'], to: 'active', actor: 'lender' },
  return: { from: ['active'], to: 'returned_pending', actor: 'borrower' },
  receipt: { from: ['returned_pending'], to: 'completed', actor: 'lender' },
};

export interface TransitionLoanInput {
  loanId: string;
  action: LoanAction;
  actorAgentId: string;
  note?: string;
  proof?: Proof;
}

export function transitionLoan(input: TransitionLoanInput): Loan {
  const loan = getLoan(input.loanId);
  const rule = TRANSITIONS[input.action];
  if (!rule) throw new LoobError(400, 'invalid_action', `Unknown action ${input.action}`);
  getAgent(input.actorAgentId);
  if (!rule.from.includes(loan.status)) {
    throw new LoobError(
      409,
      'invalid_transition',
      `Cannot ${input.action} a loan in status "${loan.status}" (allowed from: ${rule.from.join(', ')})`
    );
  }
  const isLender = input.actorAgentId === loan.lenderAgentId;
  const isBorrower = input.actorAgentId === loan.borrowerAgentId;
  if (rule.actor === 'lender' && !isLender) {
    throw new LoobError(403, 'forbidden', `Only the lender can ${input.action} this loan`);
  }
  if (rule.actor === 'borrower' && !isBorrower) {
    throw new LoobError(403, 'forbidden', `Only the borrower can ${input.action} this loan`);
  }
  if (rule.actor === 'either' && !isLender && !isBorrower) {
    throw new LoobError(403, 'forbidden', 'Not a party to this loan');
  }
  if (input.action === 'handover' && input.proof) {
    const p = input.proof;
    const validMethods = ['nfc', 'qr', 'location', 'manual'];
    if (!validMethods.includes(p.method)) {
      throw new LoobError(400, 'invalid_proof', `proof.method must be one of ${validMethods.join(', ')}`);
    }
  }

  const now = nowIso();
  const entry: TimelineEntry = {
    at: now,
    actorAgentId: input.actorAgentId,
    action: input.action,
    note: input.note,
    proof: input.proof,
  };
  const patch: Partial<Loan> = {
    status: rule.to,
    timeline: [...loan.timeline, entry],
    updatedAt: now,
  };
  if (input.action === 'handover' && input.proof) patch.proof = input.proof;
  if (rule.to === 'completed') {
    patch.completedAt = now;
    // Resource becomes available again.
    updateNodeData<Resource>(loan.resourceId, { updatedAt: now });
  }
  const node = updateNodeData<Loan>(loan.id, patch);
  const updated = node.data;

  const evType =
    {
      accept: 'loan.accepted',
      decline: 'loan.declined',
      cancel: 'loan.cancelled',
      handover: 'loan.handover',
      return: 'loan.returned',
      receipt: 'loan.completed',
    }[input.action];
  const evData: Record<string, any> = {
    loanId: loan.id,
    resourceId: loan.resourceId,
    lenderAgentId: loan.lenderAgentId,
    borrowerAgentId: loan.borrowerAgentId,
    actorAgentId: input.actorAgentId,
  };
  if (rule.to === 'completed') {
    const res = getNode<Resource>(loan.resourceId)?.data;
    evData.resourceTitle = loan.resourceTitle;
    evData.resourceKind = loan.resourceKind || res?.kind;
    evData.communityId = res?.communityId;
    evData.tags = res?.tags;
    evData.proof = updated.proof || null;
  }
  appendEvent(evType, input.actorAgentId, evData);

  // Update tag-based ownership edges: add a LENT edge once active.
  if (input.action === 'handover') {
    addEdge(loan.lenderAgentId, loan.borrowerAgentId, 'LENT', { loanId: loan.id });
  }
  return updated;
}

// ---------------------------------------------------------------------------
// Vouches
// ---------------------------------------------------------------------------

export function vouch(input: {
  fromAgentId: string;
  toAgentId: string;
  loanId: string;
}): { ok: true; eventSeq: number } {
  const loan = getLoan(input.loanId);
  if (loan.status !== 'completed') {
    throw new LoobError(409, 'loan_not_completed', 'You can only vouch after a loan is completed');
  }
  const pair = [loan.lenderAgentId, loan.borrowerAgentId];
  if (!pair.includes(input.fromAgentId) || !pair.includes(input.toAgentId) || input.fromAgentId === input.toAgentId) {
    throw new LoobError(403, 'not_counterparty', 'Vouches are only between the two parties of a completed loan');
  }
  getAgent(input.fromAgentId);
  getAgent(input.toAgentId);
  const already = listEvents({ types: ['vouch.given'] }).find(
    (e) => e.data?.loanId === loan.id && e.data?.fromAgentId === input.fromAgentId
  );
  if (already) throw new LoobError(409, 'already_vouched', 'Already vouched for this loan');
  const ev = appendEvent('vouch.given', input.fromAgentId, {
    fromAgentId: input.fromAgentId,
    toAgentId: input.toAgentId,
    loanId: loan.id,
  });
  addEdge(input.fromAgentId, input.toAgentId, 'VOUCHES', { loanId: loan.id });
  return { ok: true, eventSeq: ev.seq };
}

/** Loan ids this agent has already vouched for (one vouch per loan per agent). */
export function vouchedLoanIds(agentId: string): string[] {
  return listEvents({ types: ['vouch.given'] })
    .filter((e) => e.data?.fromAgentId === agentId)
    .map((e) => e.data?.loanId)
    .filter((id: unknown): id is string => typeof id === 'string');
}

// ---------------------------------------------------------------------------
// Trust + nudges ("your Pokémon asks you...")
// ---------------------------------------------------------------------------

function agentsMap(): Map<string, Agent> {
  const m = new Map<string, Agent>();
  for (const n of listNodes<Agent>('agent')) m.set(n.id, n.data);
  return m;
}

export function normalizeMinTrustLevel(value: unknown): number | undefined {
  if (value == null || value === '' || value === 0) return undefined;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < 1 || n > LEVELS[LEVELS.length - 1].level) {
    throw new LoobError(400, 'invalid_trust_level', `minTrustLevel must be a whole number from 1 to ${LEVELS[LEVELS.length - 1].level}`);
  }
  return n === 1 ? undefined : n;
}

export function assertBorrowerMeetsTrust(resource: { minTrustLevel?: number; title?: string }, borrowerAgentId: string): void {
  const min = resource.minTrustLevel;
  if (!min || min <= 1) return;
  const trust = getAgentTrust(borrowerAgentId);
  if (trust.level.level < min) {
    const needed = LEVELS.find((level) => level.level === min);
    throw new LoobError(
      403,
      'trust_too_low',
      `This listing is for ${needed?.title || `level ${min}`} and above. Your trust is ${trust.level.title}.`
    );
  }
}

export interface AgentTrustSummary extends TrustSummary {
  companions: CompanionTrustSummary[];
  companionFeedXp: number;
  activeCompanionId?: string;
}

export function getAgentTrust(agentId: string): AgentTrustSummary {
  const agent = getAgent(agentId);
  const events = listEvents();
  const agents = agentsMap();
  const base = computeAgentTrust(agentId, events, agents);
  const companions = computeCompanionTrust(agentId, events, agents);
  const feed = companionFeedXp(companions);
  const xp = base.xp + feed;
  const entries = [...base.entries];
  if (feed > 0) {
    entries.push({
      seq: events.length + 1,
      type: 'companion',
      xp: feed,
      at: events[events.length - 1]?.createdAt || new Date().toISOString(),
      role: 'companion',
      reason: 'Companion deals fed into your trust',
    });
  }
  return {
    ...base,
    xp,
    level: levelForXp(xp),
    entries,
    companions,
    companionFeedXp: feed,
    activeCompanionId: agent.companionId,
  };
}

export function getLeaderboard(communityId?: string, limit = 20) {
  const agents = listAgents(communityId);
  const rows = agents.map((a) => {
    const t = getAgentTrust(a.id);
    return {
      agent: a,
      xp: t.xp,
      level: t.level.level,
      title: t.level.title,
      loansGiven: t.totals.loansGiven,
      vouchesReceived: t.totals.vouchesReceived,
    };
  });
  rows.sort((a, b) => b.xp - a.xp || a.agent.name.localeCompare(b.agent.name));
  return rows.slice(0, limit);
}

export function getNudges(agentId: string): Nudge[] {
  const agent = getAgent(agentId);
  const nudges: Nudge[] = [];
  const trust = getAgentTrust(agentId);
  const loans = listLoans({ agentId });
  const offered = listResources({ agentId, limit: 200 });
  const myIntents = listIntents({ agentId });

  // 1. A loan waiting on you
  for (const l of loans) {
    if (l.status === 'requested' && l.lenderAgentId === agentId) {
      nudges.push({
        id: `loan_${l.id}_accept`,
        kind: 'loan_action',
        text: `${getAgent(l.borrowerAgentId).name} wants to borrow "${l.resourceTitle}".`,
        ask: `Should I accept ${getAgent(l.borrowerAgentId).name}'s request to borrow "${l.resourceTitle}"?`,
        data: { loanId: l.id, action: 'accept' },
      });
    }
    if (l.status === 'returned_pending' && l.lenderAgentId === agentId) {
      nudges.push({
        id: `loan_${l.id}_receipt`,
        kind: 'loan_action',
        text: `${getAgent(l.borrowerAgentId).name} says they returned "${l.resourceTitle}". Confirm to award trust.`,
        ask: `Did you get "${l.resourceTitle}" back from ${getAgent(l.borrowerAgentId).name}? Confirming completes the loan.`,
        data: { loanId: l.id, action: 'receipt' },
      });
    }
    if (l.status === 'active' && l.borrowerAgentId === agentId) {
      nudges.push({
        id: `loan_${l.id}_return`,
        kind: 'loan_action',
        text: `You have "${l.resourceTitle}" from ${getAgent(l.lenderAgentId).name}. Mark it returned when you're done.`,
        ask: `Have you finished with "${l.resourceTitle}" and returned it to ${getAgent(l.lenderAgentId).name}?`,
        data: { loanId: l.id, action: 'return' },
      });
    }
    if (l.status === 'completed') {
      const vouched = listEvents({ types: ['vouch.given'] }).some(
        (e) => e.data?.loanId === l.id && e.data?.fromAgentId === agentId
      );
      const other = l.lenderAgentId === agentId ? l.borrowerAgentId : l.lenderAgentId;
      if (!vouched) {
        nudges.push({
          id: `loan_${l.id}_vouch`,
          kind: 'vouch',
          text: `Your loan of "${l.resourceTitle}" with ${getAgent(other).name} is complete. Vouch for them to say thanks.`,
          ask: `Would you like to vouch for ${getAgent(other).name} after the "${l.resourceTitle}" loan?`,
          data: { loanId: l.id, toAgentId: other },
        });
      }
    }
  }

  // 2. Needs you can help with (from your open 'open_to' / offers, or community needs)
  const communityNeeds = listIntents({ kind: 'need', communityId: agent.communityId }).filter(
    (i) => i.agentId !== agentId
  );
  for (const need of communityNeeds.slice(0, 20)) {
    const r = scoreOverlap(
      need.text, need.tags, need.category, need.communityId,
      `${agent.name} ${agent.description || ''}`, [], undefined, agent.communityId
    );
    // Match against what this agent already offers
    const matchingResource = offered.find((res) => {
      const s = scoreOverlap(
        need.text, need.tags, need.category, need.communityId,
        `${res.title} ${res.description}`, res.tags, res.category, res.communityId
      );
      return s.score >= 3;
    });
    if (matchingResource) {
      nudges.push({
        id: `need_${need.id}`,
        kind: 'match_found',
        text: `${getAgent(need.agentId).name} needs "${need.text}" and your "${matchingResource.title}" could help.`,
        ask: `Someone in your community is looking for "${need.text}". Want me to tell them about your "${matchingResource.title}"?`,
        data: { intentId: need.id, resourceId: matchingResource.id },
      });
    }
    void r;
  }

  // 3. Needs of yours with matches
  for (const intent of myIntents.filter((i) => i.kind === 'need')) {
    const { matches } = findMatches(intent.id, { limit: 3 });
    if (matches.length) {
      const top = matches[0];
      nudges.push({
        id: `match_${intent.id}`,
        kind: 'match_found',
        text: `Your need "${intent.text}" matches ${matches.length} offering(s), best: "${top.resource?.title}" from ${top.agent?.name}.`,
        ask: `We found something for your request "${intent.text}": "${top.resource?.title}" from ${top.agent?.name}. Want me to request it?`,
        data: { intentId: intent.id, resourceId: top.resource?.id },
      });
    }
  }

  // 4. Level progress
  if (trust.level.nextLevelAt !== null) {
    const topKind = offered.length ? undefined : 'a skill';
    nudges.push({
      id: 'level_progress',
      kind: 'level_progress',
      text: `Level ${trust.level.level} ${trust.level.title} · ${trust.level.xpToNext} XP to ${trust.level.nextTitle}.`,
      ask: `You're ${trust.level.xpToNext} XP from ${trust.level.nextTitle}. ${topKind ? 'Sharing a skill or item earns trust fast.' : 'A completed loan or a vouch earns trust.'}`,
      data: { xp: trust.xp, next: trust.level.nextLevelAt },
    });
  }

  // 5. Share something (only if nothing offered yet)
  if (offered.length === 0) {
    nudges.unshift({
      id: 'share_something',
      kind: 'share_something',
      text: `${agent.name} hasn't shared anything yet.`,
      ask: `Do you have any gear, a space, or a skill you could share with ${agent.communityId ? 'your community' : 'the community'}? Even a spare tool or an hour of what you're good at helps someone.`,
      data: { quickKinds: ['space', 'item', 'skill'] },
    });
  }

  // 6. Business promotion nudge for business agents
  if (agent.kind === 'business' && offered.every((r) => !r.business)) {
    nudges.push({
      id: 'business_promote',
      kind: 'share_something',
      text: 'Offer something from your business to the community; supporters get visible credit.',
      ask: 'Want to lend something your business owns or offer a skill? Community supporters show up on the Loobrary with their name and a link.',
      data: { business: true },
    });
  }

  return nudges;
}

export interface AgentBriefing {
  agent: Agent;
  trust: TrustSummary;
  nudges: Nudge[];
  pendingLoans: Loan[];
  topAsk: string | null;
  ledger: { ok: boolean; count: number; head?: string };
}

export function getAgentBriefing(agentId: string): AgentBriefing {
  const agent = getAgent(agentId);
  const trust = getAgentTrust(agentId);
  const nudges = getNudges(agentId);
  const pending = listLoans({ agentId }).filter((l) => !['completed', 'declined', 'cancelled'].includes(l.status));
  const top = nudges.find((n) => n.kind === 'share_something' || n.kind === 'loan_action' || n.kind === 'match_found') || nudges[0];
  return {
    agent,
    trust,
    nudges,
    pendingLoans: pending,
    topAsk: top?.ask || null,
    ledger: verifyLedger(),
  };
}

// ---------------------------------------------------------------------------
// Graph views / stats
// ---------------------------------------------------------------------------

export function getCommunityGraph(communityId: string) {
  const community = getCommunity(communityId);
  const memberNodes = neighbors(communityId, 'MEMBER_OF', 'in');
  // Drill listings never reach a graph view; examples stay, flagged below.
  const resourceNodes = neighbors(communityId, 'IN_COMMUNITY', 'in').filter(
    (n) => !isHiddenResource(n.data as Resource)
  );
  const memberIds = new Set(memberNodes.map((n) => n.id));
  const intents = listIntents({ communityId });
  const edges: { src: string; dst: string; rel: string }[] = [];
  for (const m of memberNodes) edges.push({ src: m.id, dst: communityId, rel: 'MEMBER_OF' });
  for (const r of resourceNodes) {
    edges.push({ src: r.id, dst: communityId, rel: 'IN_COMMUNITY' });
    const owner = (r.data as Resource).ownerAgentId;
    edges.push({ src: owner, dst: r.id, rel: 'OWNS' });
  }
  for (const i of intents) edges.push({ src: i.agentId, dst: i.id, rel: 'EXPRESSES' });
  const loans = listNodes<Loan>('loan').map((n) => n.data).filter((l) => {
    const res = getNode<Resource>(l.resourceId)?.data;
    return res?.communityId === communityId;
  });
  return {
    community,
    nodes: {
      community,
      agents: memberNodes.map((n) => n.data as Agent),
      resources: resourceNodes.map((n) => ({
        ...(n.data as Resource),
        example: isExampleResource(n.data as Resource),
      })),
      intents,
      loans,
    },
    edges,
    stats: {
      members: memberNodes.length,
      resources: resourceNodes.length,
      needs: intents.filter((i) => i.kind === 'need').length,
      skills: resourceNodes.filter((n) => (n.data as Resource).kind === 'skill').length,
      completedLoans: loans.filter((l) => l.status === 'completed').length,
    },
  };
}

export function stats() {
  const ledger = verifyLedger();
  return {
    nodes: {
      agents: countNodes('agent'),
      communities: countNodes('community'),
      resources:
        countNodes('resource') -
        listNodes<Resource>('resource').filter((n) => isHiddenResource(n.data)).length,
      intents: countNodes('intent'),
      loans: countNodes('loan'),
      negotiations: countNodes('negotiation'),
    },
    events: eventCount(),
    ledger,
  };
}

export function searchGraph(q: string, limit = 20) {
  const items: { type: 'resource' | 'intent' | 'agent' | 'community'; id: string; label: string; score: number }[] = [];
  const toks = tokens(q);
  const scoreText = (text: string) => toks.filter((t) => text.toLowerCase().includes(t)).length;
  for (const n of listNodes<Resource>('resource')) {
    if (isHiddenResource(n.data)) continue;
    const s = scoreText(`${n.data.title} ${n.data.description} ${n.data.tags.join(' ')}`);
    if (s > 0) items.push({ type: 'resource', id: n.id, label: n.data.title, score: s });
  }
  for (const n of listNodes<Intent>('intent')) {
    const s = scoreText(`${n.data.text} ${n.data.tags.join(' ')}`);
    if (s > 0) items.push({ type: 'intent', id: n.id, label: n.data.text.slice(0, 80), score: s });
  }
  for (const n of listNodes<Agent>('agent')) {
    const s = scoreText(`${n.data.name} ${n.data.description || ''}`);
    if (s > 0) items.push({ type: 'agent', id: n.id, label: n.data.name, score: s });
  }
  for (const n of listNodes<Community>('community')) {
    const s = scoreText(`${n.data.name} ${n.data.description || ''}`);
    if (s > 0) items.push({ type: 'community', id: n.id, label: n.data.name, score: s });
  }
  items.sort((a, b) => b.score - a.score);
  return items.slice(0, limit);
}

/** Sync communities from Loob's existing Loobricate store into the graph. */
export async function syncLoobricates(): Promise<{ synced: Community[] }> {
  // Lazy import so the graph engine also runs standalone (MCP) without Next env.
  const { getDb } = await import('../db/index');
  const db = getDb() as any;
  const coll = await db.collection('usersandloobricates');
  const rows = await (await coll.find({ dataType: 'loobricate' })).toArray();
  const synced: Community[] = [];
  for (const row of rows) {
    const name = row.name || row._id;
    if (!name) continue;
    const loc = row.location;
    const c = registerCommunity({
      name,
      description: row.description,
      loobricateId: String(row._id),
      location:
        loc && typeof loc === 'object'
          ? { label: loc.address || loc.label, lat: loc.latitude ?? loc.lat, lng: loc.longitude ?? loc.lng }
          : undefined,
    });
    synced.push(c);
  }
  return { synced };
}

export { BASE_XP, levelForXp, PAIR_WINDOW_DAYS, verifyLedger };
export type { TrustSummary, Nudge, Loan, Resource, Agent, Community, Intent, Match };
