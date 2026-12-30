/**
 * @jest-environment node
 */
// Loobrary graph backend — HTTP router behaviour.
// Runs against a fresh temporary SQLite file per test (node:sqlite).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { routeLoobrary, _resetLoobraryDbForTests } from '../http';
import { verifyLedger } from '../db';

let tmpDir: string;
let dbPath: string;
let fileCounter = 0;

function req(method: string, url: string, body?: any) {
  const u = new URL(url, 'http://localhost');
  const segments = u.pathname.replace(/^\/api\/loobrary\/?/, '').split('/').filter(Boolean);
  return routeLoobrary({
    method,
    segments,
    query: u.searchParams,
    body,
    headers: {},
  });
}

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loobrary-http-'));
});

beforeEach(() => {
  fileCounter += 1;
  dbPath = path.join(tmpDir, `http-${fileCounter}.sqlite`);
  _resetLoobraryDbForTests(dbPath);
});

afterEach(() => {
  _resetLoobraryDbForTests();
});

afterAll(() => {
  _resetLoobraryDbForTests();
  delete process.env.LOOBRARY_DB_PATH;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function registerAgent(ownerId: string, name: string, extra: Record<string, any> = {}) {
  const res = await req('POST', '/api/loobrary/agents', { ownerId, name, ...extra });
  expect(res.status).toBe(201);
  return res.body.agent;
}

async function offerResource(agentId: string, overrides: Record<string, any> = {}) {
  const res = await req('POST', '/api/loobrary/resources', {
    agentId,
    kind: 'item',
    title: 'Camp Stove',
    description: 'Two-burner propane stove in good condition',
    tags: ['camping', 'outdoors'],
    ...overrides,
  });
  expect(res.status).toBe(201);
  return res.body.resource;
}

async function completeLoanThroughHttp(resourceId: string, lenderId: string, borrowerId: string, proof?: any) {
  const requested = await req('POST', '/api/loobrary/loans', { resourceId, borrowerAgentId: borrowerId });
  expect(requested.status).toBe(201);
  const loanId = requested.body.loan.id;

  const accepted = await req('POST', `/api/loobrary/loans/${loanId}/transition`, {
    action: 'accept',
    actorAgentId: lenderId,
  });
  expect(accepted.status).toBe(200);

  const handover = await req('POST', `/api/loobrary/loans/${loanId}/transition`, {
    action: 'handover',
    actorAgentId: lenderId,
    proof,
  });
  expect(handover.status).toBe(200);

  const returned = await req('POST', `/api/loobrary/loans/${loanId}/transition`, {
    action: 'return',
    actorAgentId: borrowerId,
  });
  expect(returned.status).toBe(200);

  const receipt = await req('POST', `/api/loobrary/loans/${loanId}/transition`, {
    action: 'receipt',
    actorAgentId: lenderId,
  });
  expect(receipt.status).toBe(200);
  return { loanId, receipt };
}

describe('GET /api/loobrary/health and /stats', () => {
  it('reports an empty healthy graph on a fresh DB', async () => {
    const health = await req('GET', '/api/loobrary/health');
    expect(health.status).toBe(200);
    expect(health.body).toMatchObject({
      ok: true,
      db: dbPath,
      nodes: { agents: 0, communities: 0, resources: 0, intents: 0, loans: 0, negotiations: 0 },
      events: 0,
      ledger: { ok: true, count: 0 },
    });

    const stats = await req('GET', '/api/loobrary/stats');
    expect(stats.status).toBe(200);
    expect(stats.body.nodes).toEqual({ agents: 0, communities: 0, resources: 0, intents: 0, loans: 0, negotiations: 0 });
    expect(stats.body.events).toBe(0);
    expect(stats.body.ledger.ok).toBe(true);
  });

  it('reflects created graph nodes and a valid ledger in health/stats', async () => {
    const agent = await registerAgent('owner-health', 'Health Tester');
    await offerResource(agent.id, { title: 'Hedge Trimmer' });

    const health = await req('GET', '/api/loobrary/health');
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);
    expect(health.body.nodes.agents).toBe(1);
    expect(health.body.nodes.resources).toBe(1);
    // agent.registered + resource.offered
    expect(health.body.events).toBe(2);
    expect(health.body.ledger.ok).toBe(true);
    expect(health.body.ledger.count).toBe(2);
  });

  it('serves the root discovery document and 404s unknown routes', async () => {
    const root = await req('GET', '/api/loobrary/');
    expect(root.status).toBe(200);
    expect(root.body.name).toBe('loobrary-graph');
    expect(root.body.endpoints).toEqual(expect.arrayContaining(['GET  /api/loobrary/health']));

    const missing = await req('GET', '/api/loobrary/does-not-exist');
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('not_found');
  });
});

describe('agents, resource offers, search and filtering', () => {
  it('creates an agent and exposes its zero trust state', async () => {
    const agent = await registerAgent('owner-1', 'Maya');
    expect(agent).toMatchObject({ ownerId: 'owner-1', name: 'Maya', kind: 'person' });

    const res = await req('GET', `/api/loobrary/agents/${agent.id}`);
    expect(res.status).toBe(200);
    expect(res.body.agent.id).toBe(agent.id);
    expect(res.body.trust.xp).toBe(0);
    expect(res.body.trust.level).toMatchObject({ level: 1, title: 'Seed', minXp: 0, nextLevelAt: 30 });
    expect(res.body.trust.entries).toEqual([]);
  });

  it('offers resources and filters them by kind, tag, agent, query and availability', async () => {
    const alice = await registerAgent('owner-alice', 'Alice');
    const bob = await registerAgent('owner-bob', 'Bob');

    const skill = await offerResource(alice.id, {
      kind: 'skill',
      title: 'Bike Repair Workshop',
      description: 'Fix a flat and tune brakes together',
      tags: ['Bikes', 'Repair'],
      category: 'Mechanics',
    });
    const space = await offerResource(bob.id, {
      kind: 'space',
      title: 'Community Kitchen',
      description: 'Shared cooking space on Sundays',
      tags: ['food'],
      availability: 'unavailable',
    });

    // Auto-tagging adds kind and category, normalised to lowercase slugs.
    expect(skill.tags).toEqual(expect.arrayContaining(['bikes', 'repair', 'skill', 'mechanics']));
    expect(skill).toMatchObject({ kind: 'skill', title: 'Bike Repair Workshop', ownerAgentId: alice.id });
    expect(skill.owner.id).toBe(alice.id);

    const byKind = await req('GET', '/api/loobrary/resources?kind=skill');
    expect(byKind.status).toBe(200);
    expect(byKind.body.resources.map((r: any) => r.id)).toEqual([skill.id]);

    const byTag = await req('GET', '/api/loobrary/resources?tag=bikes');
    expect(byTag.body.resources.map((r: any) => r.id)).toEqual([skill.id]);

    const byAgent = await req('GET', `/api/loobrary/resources?agentId=${bob.id}`);
    expect(byAgent.body.resources.map((r: any) => r.id)).toEqual([space.id]);

    const byQuery = await req('GET', '/api/loobrary/resources?q=brakes');
    expect(byQuery.body.resources.map((r: any) => r.id)).toEqual([skill.id]);

    const availableOnly = await req('GET', '/api/loobrary/resources?available=1');
    expect(availableOnly.body.resources.map((r: any) => r.id)).toEqual([skill.id]);

    const search = await req('GET', '/api/loobrary/search?q=kitchen');
    expect(search.status).toBe(200);
    expect(search.body.query).toBe('kitchen');
    expect(search.body.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'resource', id: space.id, label: 'Community Kitchen' }),
      ])
    );
    expect(search.body.results.some((r: any) => r.id === skill.id)).toBe(false);

    const fetched = await req('GET', `/api/loobrary/resources/${skill.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.resource.ownerTrust.xp).toBe(0);
  });

  it('rejects invalid resources and unknown agents', async () => {
    const alice = await registerAgent('owner-alice', 'Alice');

    const badKind = await req('POST', '/api/loobrary/resources', {
      agentId: alice.id,
      kind: 'weapon',
      title: 'Morningstar',
    });
    expect(badKind.status).toBe(400);
    expect(badKind.body.code).toBe('invalid_kind');

    const noTitle = await req('POST', '/api/loobrary/resources', {
      agentId: alice.id,
      kind: 'item',
      title: '   ',
    });
    expect(noTitle.status).toBe(400);
    expect(noTitle.body.code).toBe('invalid_title');

    const ghost = await req('POST', '/api/loobrary/resources', {
      agentId: 'agt_missing',
      kind: 'item',
      title: 'Ghost item',
    });
    expect(ghost.status).toBe(404);
    expect(ghost.body.code).toBe('agent_not_found');
  });
});

describe('loan lifecycle through the HTTP layer', () => {
  it('runs request -> accept -> handover(with proof) -> return -> receipt and awards exact XP', async () => {
    const lender = await registerAgent('owner-lender', 'Lender Lou');
    const borrower = await registerAgent('owner-borrower', 'Borrower Bea');
    const resource = await offerResource(lender.id, { kind: 'item', title: 'Camp Stove' });

    // 1. request
    const requested = await req('POST', '/api/loobrary/loans', {
      resourceId: resource.id,
      borrowerAgentId: borrower.id,
      note: 'Weekend trip',
    });
    expect(requested.status).toBe(201);
    const loan = requested.body.loan;
    expect(loan).toMatchObject({
      status: 'requested',
      lenderAgentId: lender.id,
      borrowerAgentId: borrower.id,
      resourceId: resource.id,
      resourceKind: 'item',
    });
    expect(loan.timeline).toHaveLength(1);
    expect(loan.timeline[0].action).toBe('request');

    // A second open loan for the same resource is rejected.
    const duplicate = await req('POST', '/api/loobrary/loans', {
      resourceId: resource.id,
      borrowerAgentId: borrower.id,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('already_on_loan');

    // Wrong actor cannot accept (borrower tries).
    const wrongAccept = await req('POST', `/api/loobrary/loans/${loan.id}/transition`, {
      action: 'accept',
      actorAgentId: borrower.id,
    });
    expect(wrongAccept.status).toBe(403);
    expect(wrongAccept.body.code).toBe('forbidden');

    // 2. accept (lender)
    const accepted = await req('POST', `/api/loobrary/loans/${loan.id}/transition`, {
      action: 'accept',
      actorAgentId: lender.id,
    });
    expect(accepted.status).toBe(200);
    expect(accepted.body.loan.status).toBe('accepted');
    expect(accepted.body.giverTrust.xp).toBe(0);

    // Receipt cannot be forced early: only valid from returned_pending.
    const earlyReceipt = await req('POST', `/api/loobrary/loans/${loan.id}/transition`, {
      action: 'receipt',
      actorAgentId: lender.id,
    });
    expect(earlyReceipt.status).toBe(409);
    expect(earlyReceipt.body.code).toBe('invalid_transition');

    // 3. handover with QR proof (lender)
    const proof = { method: 'qr', tagId: 'qr-camp-stove-1' };
    const handover = await req('POST', `/api/loobrary/loans/${loan.id}/transition`, {
      action: 'handover',
      actorAgentId: lender.id,
      proof,
    });
    expect(handover.status).toBe(200);
    expect(handover.body.loan.status).toBe('active');
    expect(handover.body.loan.proof).toEqual(proof);
    expect(handover.body.giverTrust.xp).toBe(0);

    // 4. return (borrower). Lender cannot return it for them.
    const wrongReturn = await req('POST', `/api/loobrary/loans/${loan.id}/transition`, {
      action: 'return',
      actorAgentId: lender.id,
    });
    expect(wrongReturn.status).toBe(403);
    const returned = await req('POST', `/api/loobrary/loans/${loan.id}/transition`, {
      action: 'return',
      actorAgentId: borrower.id,
    });
    expect(returned.status).toBe(200);
    expect(returned.body.loan.status).toBe('returned_pending');
    // Still no XP before the lender confirms receipt.
    expect(returned.body.giverTrust.xp).toBe(0);

    // 5. receipt (lender) — completion awards trust.
    const receipt = await req('POST', `/api/loobrary/loans/${loan.id}/transition`, {
      action: 'receipt',
      actorAgentId: lender.id,
    });
    expect(receipt.status).toBe(200);
    expect(receipt.body.loan.status).toBe('completed');
    expect(receipt.body.loan.completedAt).toEqual(expect.any(String));
    expect(receipt.body.loan.timeline.map((t: any) => t.action)).toEqual([
      'request',
      'accept',
      'handover',
      'return',
      'receipt',
    ]);

    // Lender: item base 25 + proof-of-presence bonus 10 = 35 XP -> level 2 Sprout (threshold 30).
    expect(receipt.body.giverTrust.xp).toBe(35);
    expect(receipt.body.giverTrust.level).toMatchObject({
      level: 2,
      title: 'Sprout',
      minXp: 30,
      nextLevelAt: 100,
      nextTitle: 'Giver',
      xpToNext: 65,
    });
    // 35 -> (35-30)/(100-30) = 5/70
    expect(receipt.body.giverTrust.level.progress).toBeCloseTo(5 / 70, 10);
    expect(receipt.body.giverTrust.entries).toHaveLength(1);
    expect(receipt.body.giverTrust.entries[0]).toMatchObject({
      type: 'loan',
      xp: 35,
      role: 'giver',
      loanId: loan.id,
      counterparty: borrower.id,
      resourceKind: 'item',
    });
    expect(receipt.body.giverTrust.totals).toMatchObject({
      loansGiven: 1,
      loansTaken: 0,
      distinctCounterparties: 1,
      completedLoans: 1,
      xpBearingLoans: 1,
    });

    // Borrower: borrower base 8 + proof bonus 10 = 18 XP -> still level 1 Seed (next at 30).
    const borrowerRes = await req('GET', `/api/loobrary/agents/${borrower.id}`);
    expect(borrowerRes.body.trust.xp).toBe(18);
    expect(borrowerRes.body.trust.level).toMatchObject({
      level: 1,
      title: 'Seed',
      nextLevelAt: 30,
      xpToNext: 12,
    });
    expect(borrowerRes.body.trust.entries[0]).toMatchObject({ role: 'borrower', xp: 18 });

    // Fetch/list endpoints reflect completion.
    const fetched = await req('GET', `/api/loobrary/loans/${loan.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.loan.status).toBe('completed');
    expect(fetched.body.loan.proof).toEqual(proof);

    const completedList = await req(
      'GET',
      `/api/loobrary/loans?agentId=${lender.id}&status=completed`
    );
    expect(completedList.body.loans.map((l: any) => l.id)).toEqual([loan.id]);

    // Re-issuing receipt is rejected; XP is not double-counted.
    const secondReceipt = await req('POST', `/api/loobrary/loans/${loan.id}/transition`, {
      action: 'receipt',
      actorAgentId: lender.id,
    });
    expect(secondReceipt.status).toBe(409);
    const lenderAfter = await req('GET', `/api/loobrary/agents/${lender.id}`);
    expect(lenderAfter.body.trust.xp).toBe(35);

    // The ledger recorded every lifecycle step, in order, with a valid hash chain.
    const { events } = (await req('GET', '/api/loobrary/stats')).body;
    expect(events).toBeGreaterThanOrEqual(7); // 2 agents + resource + 5 loan events
    expect(verifyLedger()).toMatchObject({ ok: true });

    // Resource is free again after completion.
    const secondBorrower = await registerAgent('owner-third', 'Third Party');
    const secondLoan = await req('POST', '/api/loobrary/loans', {
      resourceId: resource.id,
      borrowerAgentId: secondBorrower.id,
    });
    expect(secondLoan.status).toBe(201);
  });

  it('rejects self-loans and loans between agents owned by the same owner', async () => {
    const owner = 'owner-shared';
    const a = await registerAgent(owner, 'Agent A');
    const b = await registerAgent(owner, 'Agent B');
    const other = await registerAgent('owner-other', 'Agent Other');

    const resourceA = await offerResource(a.id, { title: 'Tent' });

    // Self-loan: owner borrows its own resource.
    const self = await req('POST', '/api/loobrary/loans', {
      resourceId: resourceA.id,
      borrowerAgentId: a.id,
    });
    expect(self.status).toBe(400);
    expect(self.body.code).toBe('self_loan');

    // Same owner, different agent.
    const sameOwner = await req('POST', '/api/loobrary/loans', {
      resourceId: resourceA.id,
      borrowerAgentId: b.id,
    });
    expect(sameOwner.status).toBe(400);
    expect(sameOwner.body.code).toBe('same_owner_loan');

    // Different owner works and still starts at 0 XP.
    const ok = await req('POST', '/api/loobrary/loans', {
      resourceId: resourceA.id,
      borrowerAgentId: other.id,
    });
    expect(ok.status).toBe(201);
    expect(ok.body.loan.status).toBe('requested');
    const trust = await req('GET', `/api/loobrary/agents/${a.id}`);
    expect(trust.body.trust.xp).toBe(0);
  });
});

describe('XP cannot be granted directly through any API path', () => {
  it('ignores xp/level fields on agent creation and resource edits', async () => {
    const created = await req('POST', '/api/loobrary/agents', {
      ownerId: 'owner-gamer',
      name: 'Gamer',
      xp: 5000,
      level: 8,
      trust: { xp: 5000 },
    });
    expect(created.status).toBe(201);
    const agent = created.body.agent;
    expect(agent).not.toHaveProperty('xp');
    const trustAfterCreate = await req('GET', `/api/loobrary/agents/${agent.id}`);
    expect(trustAfterCreate.body.trust.xp).toBe(0);
    expect(trustAfterCreate.body.trust.level.level).toBe(1);
    expect(trustAfterCreate.body.trust.entries).toEqual([]);

    const resource = await offerResource(agent.id, { title: 'Drill' });
    const edited = await req('PATCH', `/api/loobrary/resources/${resource.id}`, {
      actorAgentId: agent.id,
      title: 'Drill (updated)',
      xp: 5000,
    });
    expect(edited.status).toBe(200);
    expect(edited.body.resource.title).toBe('Drill (updated)');

    const trustAfterEdit = await req('GET', `/api/loobrary/agents/${agent.id}`);
    expect(trustAfterEdit.body.trust.xp).toBe(0);
  });

  it('has no direct XP endpoint and rejects vouches before a loan is completed', async () => {
    const a = await registerAgent('owner-a', 'Alice');
    const b = await registerAgent('owner-b', 'Bob');
    const resource = await offerResource(a.id, { title: 'Ladder' });

    const patchAgent = await req('PATCH', `/api/loobrary/agents/${a.id}`, { xp: 1000 });
    expect(patchAgent.status).toBe(404);
    const xpRoute = await req('POST', `/api/loobrary/agents/${a.id}/xp`, { amount: 1000 });
    expect(xpRoute.status).toBe(404);

    const loan = await req('POST', '/api/loobrary/loans', {
      resourceId: resource.id,
      borrowerAgentId: b.id,
    });
    expect(loan.status).toBe(201);

    const earlyVouch = await req('POST', '/api/loobrary/vouch', {
      fromAgentId: b.id,
      toAgentId: a.id,
      loanId: loan.body.loan.id,
    });
    expect(earlyVouch.status).toBe(409);
    expect(earlyVouch.body.code).toBe('loan_not_completed');

    const trust = await req('GET', `/api/loobrary/agents/${a.id}`);
    expect(trust.body.trust.xp).toBe(0);
    expect(trust.body.trust.entries).toEqual([]);
  });

  it('awards vouch XP only to the counterparty after completion, once per loan', async () => {
    const a = await registerAgent('owner-a', 'Alice');
    const b = await registerAgent('owner-b', 'Bob');
    const c = await registerAgent('owner-c', 'Charlie');
    const resource = await offerResource(a.id, { title: 'Soldering Iron' });

    const { loanId } = await completeLoanThroughHttp(resource.id, a.id, b.id);

    // Non-party cannot vouch.
    const outsider = await req('POST', '/api/loobrary/vouch', {
      fromAgentId: c.id,
      toAgentId: a.id,
      loanId,
    });
    expect(outsider.status).toBe(403);
    expect(outsider.body.code).toBe('not_counterparty');

    // Borrower vouches for lender -> lender +5 (25 base, no proof bonus, + 5 = 30).
    const before = await req('GET', `/api/loobrary/loans?agentId=${b.id}`);
    expect(before.body.vouchedLoanIds).toEqual([]);
    const vouch = await req('POST', '/api/loobrary/vouch', {
      fromAgentId: b.id,
      toAgentId: a.id,
      loanId,
    });
    expect(vouch.status).toBe(200);
    const lender = await req('GET', `/api/loobrary/agents/${a.id}`);
    expect(lender.body.trust.xp).toBe(30);
    expect(lender.body.trust.level).toMatchObject({ level: 2, title: 'Sprout', xpToNext: 70 });
    expect(lender.body.trust.entries.map((e: any) => [e.type, e.xp])).toEqual([
      ['loan', 25],
      ['vouch', 5],
    ]);

    // Same loan cannot be vouched twice.
    const duplicate = await req('POST', '/api/loobrary/vouch', {
      fromAgentId: b.id,
      toAgentId: a.id,
      loanId,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('already_vouched');

    // Vouching does not grant XP to the voucher.
    const borrower = await req('GET', `/api/loobrary/agents/${b.id}`);
    expect(borrower.body.trust.xp).toBe(8);

    // The loan list now flags the loan as vouched for the borrower only, so the
    // UI can drop its Vouch button without guessing.
    const after = await req('GET', `/api/loobrary/loans?agentId=${b.id}`);
    expect(after.body.vouchedLoanIds).toContain(loanId);
    const lenderSide = await req('GET', `/api/loobrary/loans?agentId=${a.id}`);
    expect(lenderSide.body.vouchedLoanIds).toEqual([]);
    const noAgent = await req('GET', '/api/loobrary/loans');
    expect(noAgent.body.vouchedLoanIds).toEqual([]);
  });
});
