// Loobrary — agent-to-agent negotiation: HTTP flow, confirmation and emails.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { routeLoobrary, _resetLoobraryDbForTests } from '../http';
import { verifyLedger } from '../db';
import { negotiationEmailTemplate } from '../notify';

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
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loobrary-negotiation-'));
});

beforeEach(() => {
  fileCounter += 1;
  dbPath = path.join(tmpDir, `neg-${fileCounter}.sqlite`);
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

async function setup(overrides: Record<string, any> = {}) {
  const lender = (
    await req('POST', '/api/loobrary/agents', { ownerId: 'owner-lender', name: 'Lena' })
  ).body.agent;
  const borrower = (
    await req('POST', '/api/loobrary/agents', { ownerId: 'owner-borrower', name: 'Bram' })
  ).body.agent;
  const resource = (
    await req('POST', '/api/loobrary/resources', {
      agentId: lender.id,
      kind: 'item',
      title: 'Cordless Drill',
      description: '18V drill with two batteries',
      tags: ['tools'],
      location: { label: 'Kreuzberg' },
      lendingTerms: { free: false, deposit: 20, currency: '€', notes: 'Return with charged battery' },
      ...overrides,
    })
  ).body.resource;
  return { lender, borrower, resource };
}

describe('agent-to-agent negotiation flow', () => {
  it('starts a visible two-agent chat when asking to borrow (no human message needed)', async () => {
    const { lender, borrower, resource } = await setup();

    const res = await req('POST', '/api/loobrary/negotiations', {
      resourceId: resource.id,
      borrowerAgentId: borrower.id,
    });
    expect(res.status).toBe(201);
    const neg = res.body.negotiation;
    const loan = res.body.loan;

    expect(neg.status).toBe('awaiting_confirmation');
    expect(neg).toMatchObject({
      resourceId: resource.id,
      resourceTitle: 'Cordless Drill',
      borrowerAgentId: borrower.id,
      lenderAgentId: lender.id,
      borrowerName: 'Bram',
      lenderName: 'Lena',
      borrowerConfirmed: false,
      lenderConfirmed: false,
    });
    expect(neg.messages).toHaveLength(4);
    expect(neg.messages.map((m: any) => m.senderRole)).toEqual([
      'borrower',
      'lender',
      'borrower',
      'lender',
    ]);
    expect(neg.messages.map((m: any) => m.action)).toEqual([
      'propose',
      'counter',
      'accept',
      'confirm',
    ]);
    expect(neg.messages[0].senderAgentId).toBe(borrower.id);
    expect(neg.messages[1].senderAgentId).toBe(lender.id);
    for (const m of neg.messages) {
      expect(typeof m.text).toBe('string');
      expect(m.text.length).toBeGreaterThan(20);
    }
    // Terms cover pickup, return, cost and the lender's note.
    expect(neg.terms.pickup).toMatch(/evening/i);
    expect(neg.terms.returnBy).toMatch(/7 days/i);
    expect(neg.terms.cost).toContain('20');
    expect(neg.terms.notes).toBe('Return with charged battery');
    expect(neg.messages[2].text).toContain('Return with charged battery');

    // The underlying loan exists but is not accepted yet.
    expect(loan).toMatchObject({
      resourceId: resource.id,
      borrowerAgentId: borrower.id,
      lenderAgentId: lender.id,
      status: 'requested',
    });

    // Listing by either party returns the conversation.
    const forBorrower = await req('GET', `/api/loobrary/negotiations?agentId=${borrower.id}`);
    expect(forBorrower.body.negotiations.map((n: any) => n.id)).toEqual([neg.id]);
    const forLender = await req('GET', `/api/loobrary/negotiations?agentId=${lender.id}`);
    expect(forLender.body.negotiations.map((n: any) => n.id)).toEqual([neg.id]);

    const one = await req('GET', `/api/loobrary/negotiations/${neg.id}`);
    expect(one.status).toBe(200);
    expect(one.body.negotiation.id).toBe(neg.id);
    expect(one.body.loan.status).toBe('requested');

    // Health exposes negotiation nodes as well.
    const health = await req('GET', '/api/loobrary/health');
    expect(health.body.nodes.negotiations).toBe(1);
    expect(verifyLedger().ok).toBe(true);

    // Clicking Ask again reopens the same chat instead of creating a duplicate loan.
    const again = await req('POST', '/api/loobrary/negotiations', {
      resourceId: resource.id,
      borrowerAgentId: borrower.id,
    });
    expect(again.status).toBe(201);
    expect(again.body.negotiation.id).toBe(neg.id);
    expect(again.body.loan.id).toBe(loan.id);
    const loans = await req('GET', `/api/loobrary/loans?agentId=${borrower.id}`);
    expect(loans.body.loans).toHaveLength(1);
  });

  it('requires both humans to confirm before the loan is accepted', async () => {
    const { lender, borrower, resource } = await setup();
    const started = await req('POST', '/api/loobrary/negotiations', {
      resourceId: resource.id,
      borrowerAgentId: borrower.id,
    });
    const negId = started.body.negotiation.id;
    const loanId = started.body.loan.id;

    // Outsider cannot confirm or decline.
    const outsider = (
      await req('POST', '/api/loobrary/agents', { ownerId: 'owner-outsider', name: 'Osk' })
    ).body.agent;
    const outsiderConfirm = await req('POST', `/api/loobrary/negotiations/${negId}/confirm`, {
      agentId: outsider.id,
    });
    expect(outsiderConfirm.status).toBe(403);

    // Borrower confirms first: still waiting, loan still requested.
    const first = await req('POST', `/api/loobrary/negotiations/${negId}/confirm`, {
      agentId: borrower.id,
    });
    expect(first.status).toBe(200);
    expect(first.body.negotiation).toMatchObject({
      status: 'awaiting_confirmation',
      borrowerConfirmed: true,
      lenderConfirmed: false,
    });
    expect(first.body.loan.status).toBe('requested');

    // Repeating the borrower's confirmation is a harmless no-op.
    const repeat = await req('POST', `/api/loobrary/negotiations/${negId}/confirm`, {
      agentId: borrower.id,
    });
    expect(repeat.status).toBe(200);
    expect(repeat.body.loan.status).toBe('requested');

    // Lender confirms: deal locked in; loan moves requested -> accepted.
    const second = await req('POST', `/api/loobrary/negotiations/${negId}/confirm`, {
      agentId: lender.id,
    });
    expect(second.status).toBe(200);
    expect(second.body.negotiation).toMatchObject({
      status: 'confirmed',
      borrowerConfirmed: true,
      lenderConfirmed: true,
    });
    expect(second.body.loan.status).toBe('accepted');
    expect(second.body.loan.timeline.map((t: any) => t.action)).toEqual(['request', 'accept']);
    expect(second.body.loan.timeline[1].note).toBe('Deal confirmed in Loob agent chat');
    expect(second.body.negotiation.confirmedAt).toEqual(expect.any(String));

    // Confirming again does not add another accept transition.
    const third = await req('POST', `/api/loobrary/negotiations/${negId}/confirm`, {
      agentId: lender.id,
    });
    expect(third.status).toBe(200);
    expect(third.body.negotiation.status).toBe('confirmed');
    expect(third.body.loan.timeline).toHaveLength(2);

    // The accepted loan can proceed through the existing lifecycle.
    const handover = await req('POST', `/api/loobrary/loans/${loanId}/transition`, {
      action: 'handover',
      actorAgentId: lender.id,
      proof: { method: 'manual' },
    });
    expect(handover.status).toBe(200);
    expect(handover.body.loan.status).toBe('active');
  });

  it('declining cancels the proposed loan and lets the borrower ask again later', async () => {
    const { lender, borrower, resource } = await setup();
    const started = await req('POST', '/api/loobrary/negotiations', {
      resourceId: resource.id,
      borrowerAgentId: borrower.id,
    });
    const negId = started.body.negotiation.id;
    const loanId = started.body.loan.id;

    const declined = await req('POST', `/api/loobrary/negotiations/${negId}/decline`, {
      agentId: lender.id,
      note: 'Not this week',
    });
    expect(declined.status).toBe(200);
    expect(declined.body.negotiation.status).toBe('declined');
    expect(declined.body.negotiation.declinedAt).toEqual(expect.any(String));
    expect(declined.body.loan.status).toBe('cancelled');

    const afterDecline = await req('POST', `/api/loobrary/negotiations/${negId}/confirm`, {
      agentId: borrower.id,
    });
    expect(afterDecline.status).toBe(409);
    expect(afterDecline.body.code).toBe('invalid_state');

    // Loan is closed, so a fresh Ask creates a new chat.
    const again = await req('POST', '/api/loobrary/negotiations', {
      resourceId: resource.id,
      borrowerAgentId: borrower.id,
    });
    expect(again.status).toBe(201);
    expect(again.body.negotiation.id).not.toBe(negId);
    expect(again.body.loan.id).not.toBe(loanId);
    expect(again.body.loan.status).toBe('requested');
  });

  it('rejects missing fields, self-borrowing and unknown resources', async () => {
    const { borrower, resource, lender } = await setup();
    const missing = await req('POST', '/api/loobrary/negotiations', { resourceId: resource.id });
    expect(missing.status).toBe(400);

    const self = await req('POST', '/api/loobrary/negotiations', {
      resourceId: resource.id,
      borrowerAgentId: lender.id,
    });
    expect(self.status).toBe(400);
    expect(self.body.code).toBe('self_loan');

    const ghost = await req('POST', '/api/loobrary/negotiations', {
      resourceId: 'res_nope',
      borrowerAgentId: borrower.id,
    });
    expect(ghost.status).toBe(404);

    const missingNeg = await req('GET', '/api/loobrary/negotiations/neg_nope');
    expect(missingNeg.status).toBe(404);
    expect(missingNeg.body.code).toBe('negotiation_not_found');
  });

  it('voices each Loob agent through its owner’s companion persona', async () => {
    const lender = (
      await req('POST', '/api/loobrary/agents', {
        ownerId: 'owner-persona-lender',
        name: 'Lena',
        companionId: 'logis',
      })
    ).body.agent;
    const borrower = (
      await req('POST', '/api/loobrary/agents', {
        ownerId: 'owner-persona-borrower',
        name: 'Bram',
        companionId: 'harmoni',
      })
    ).body.agent;
    const resource = (
      await req('POST', '/api/loobrary/resources', {
        agentId: lender.id,
        kind: 'item',
        title: 'PA Speaker',
        description: 'Powered speaker for a community event',
        tags: ['sound'],
      })
    ).body.resource;

    const res = await req('POST', '/api/loobrary/negotiations', {
      resourceId: resource.id,
      borrowerAgentId: borrower.id,
    });
    expect(res.status).toBe(201);
    const texts = res.body.negotiation.messages.map((m: any) => m.text);
    // Speaker labels come from the transcript, so the message text stays
    // natural (no repeated "Harmoni here — Bram's Loob agent" prefixes).
    expect(res.body.negotiation.messages[0].text).not.toContain('Harmoni here');
    expect(res.body.negotiation.messages[0].text).toContain('Bram');
    expect(res.body.negotiation.messages[1].text).not.toContain('Logis here');
    expect(res.body.negotiation.messages[1].text).toContain('Bram');
    expect(res.body.negotiation.messages[1].text).toContain('available');
    expect(res.body.negotiation.borrowerCompanionId).toBe('harmoni');
    expect(res.body.negotiation.lenderCompanionId).toBe('logis');
    expect(texts[0]).toContain('PA Speaker');
  });
});

describe('negotiation email nudge', () => {
  it('renders the proposed deal, both names and a deep link, escaping user text', () => {
    const neg: any = {
      id: 'neg_abc123',
      resourceTitle: 'Drill <script>alert(1)</script>',
      borrowerAgentId: 'agt_b',
      lenderAgentId: 'agt_l',
      borrowerName: 'Bram',
      lenderName: 'Lena',
      terms: {
        pickup: 'Sat 19 Dec, evening (18:00–19:00)',
        returnBy: 'Within 7 days — by Fri 25 Dec',
        cost: '€20 refundable deposit',
        exchange: 'A hand in return',
        notes: 'Return clean',
      },
    };

    const borrowerMail = negotiationEmailTemplate(neg, 'agt_b', 'proposed');
    expect(borrowerMail.subject).toContain('Drill <script>');
    expect(borrowerMail.html).toContain('Hey Bram,');
    expect(borrowerMail.html).toContain('Lena');
    expect(borrowerMail.html).toContain('Sat 19 Dec');
    expect(borrowerMail.html).toContain('negotiation=neg_abc123');
    expect(borrowerMail.html).toContain('view=Loobrary');
    // User-controlled title is escaped in HTML.
    expect(borrowerMail.html).not.toContain('<script>alert(1)</script>');
    expect(borrowerMail.html).toContain('&lt;script&gt;');

    const lenderReminder = negotiationEmailTemplate(neg, 'agt_l', 'reminder');
    expect(lenderReminder.subject).toMatch(/Waiting on your confirmation/i);
    expect(lenderReminder.html).toContain('Hey Lena,');
    expect(lenderReminder.html).toContain('just needs your nod');
  });
});


describe('host an event orchestration', () => {
  it('creates the host agent, opens one negotiation per matched listing and reports gaps', async () => {
    const { lender, resource } = await setup();

    const res = await req('POST', '/api/loobrary/host-events', {
      eventName: '  Midsummer courtyard party  ',
      ownerId: 'owner-host',
      name: 'Hana',
      companionId: 'logis',
      needs: [
        { id: 'speaker-stack', name: 'Speaker stack', resourceId: resource.id },
        { id: 'catering', name: 'Catering', resourceId: null },
        { id: 'main-hall', name: 'Main hall', resourceId: 'res_missing' },
        { id: 'speaker-stack', name: 'Speaker stack', resourceId: resource.id },
        { id: 'custom-0', name: 'Cloakroom', resourceId: null },
      ],
    });

    expect(res.status).toBe(201);
    expect(res.body.event).toEqual({
      name: 'Midsummer courtyard party',
      needs: 5,
      started: 1,
      unmatched: 4,
    });
    expect(res.body.agent.name).toBe('Hana');
    expect(res.body.proposals).toHaveLength(1);
    expect(res.body.proposals[0]).toMatchObject({
      needId: 'speaker-stack',
      needName: 'Speaker stack',
      resourceId: resource.id,
      resourceTitle: 'Cordless Drill',
      lenderName: lender.name,
      status: 'awaiting_confirmation',
    });
    expect(typeof res.body.proposals[0].negotiationId).toBe('string');
    expect(res.body.unmatched.map((u: any) => u.needName)).toEqual([
      'Catering',
      'Main hall',
      'Speaker stack',
      'Cloakroom',
    ]);
    expect(res.body.unmatched.map((u: any) => u.reason)).toEqual([
      'no_listing',
      'listing_missing',
      'duplicate_listing',
      'no_listing',
    ]);
    expect(res.body.emailed).toBe(false); // tests never send email

    const agents = await req('GET', '/api/loobrary/agents');
    const host = agents.body.agents.find((a: any) => a.ownerId === 'owner-host');
    expect(host).toMatchObject({ name: 'Hana', companionId: 'logis' });

    // The deal is a visible two-agent negotiation waiting for confirmation.
    const neg = await req('GET', `/api/loobrary/negotiations/${res.body.proposals[0].negotiationId}`);
    expect(neg.body.negotiation).toMatchObject({
      resourceId: resource.id,
      borrowerAgentId: host.id,
      lenderAgentId: lender.id,
      status: 'awaiting_confirmation',
    });
    expect(neg.body.negotiation.messages.length).toBeGreaterThanOrEqual(2);

    // Re-running the briefing is idempotent: no second loan/negotiation is minted.
    const again = await req('POST', '/api/loobrary/host-events', {
      eventName: 'Midsummer courtyard party',
      ownerId: 'owner-host',
      name: 'Hana',
      needs: [{ id: 'speaker-stack', name: 'Speaker stack', resourceId: resource.id }],
    });
    expect(again.status).toBe(201);
    expect(again.body.proposals[0].negotiationId).toBe(res.body.proposals[0].negotiationId);
    expect(again.body.agent.id).toBe(res.body.agent.id);
    const health = await req('GET', '/api/loobrary/health');
    expect(health.body.nodes.negotiations).toBe(1);
    expect(health.body.nodes.agents).toBe(3); // lender + unused borrower from setup + host
  });

  it('rejects a missing event name, owner or needs list', async () => {
    expect((await req('POST', '/api/loobrary/host-events', { ownerId: 'o', needs: [] })).status).toBe(400);
    expect(
      (await req('POST', '/api/loobrary/host-events', { eventName: 'X', needs: [] })).status
    ).toBe(400);
    expect(
      (await req('POST', '/api/loobrary/host-events', { eventName: 'X', ownerId: 'o' })).status
    ).toBe(400);
  });
});
