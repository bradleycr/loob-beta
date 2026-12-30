// Loobrary — the "While you were away" digest: what a person sees when they
// come back after their companion kept working.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _resetLoobraryDbForTests } from '../http';
import * as engine from '../engine';
import { updateNodeData } from '../db';
import { startNegotiation, confirmNegotiation } from '../negotiation';
import { buildAwayDigest, AWAY_DIGEST_MAX_ITEMS } from '../awayDigest';

let tmpDir: string;
let fileCounter = 0;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loobrary-away-'));
});

beforeEach(() => {
  fileCounter += 1;
  _resetLoobraryDbForTests(path.join(tmpDir, `away-${fileCounter}.sqlite`));
});

afterEach(() => {
  _resetLoobraryDbForTests();
});

afterAll(() => {
  _resetLoobraryDbForTests();
  delete process.env.LOOBRARY_DB_PATH;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function person(ownerId: string, name: string) {
  return engine.registerAgent({ ownerId, name });
}

function offer(agentId: string, title = 'Cordless Drill') {
  return engine.offerResource({
    agentId,
    kind: 'item',
    title,
    description: '18V drill with two batteries',
    tags: ['tools', 'drill'],
  } as any) as any;
}

function completeLoan(resourceId: string, borrowerId: string, lenderId: string) {
  const loan = engine.requestLoan({ resourceId, borrowerAgentId: borrowerId });
  engine.transitionLoan({ loanId: loan.id, action: 'accept', actorAgentId: lenderId });
  engine.transitionLoan({ loanId: loan.id, action: 'handover', actorAgentId: lenderId });
  engine.transitionLoan({ loanId: loan.id, action: 'return', actorAgentId: borrowerId });
  return engine.transitionLoan({ loanId: loan.id, action: 'receipt', actorAgentId: lenderId });
}

describe('buildAwayDigest', () => {
  it('is quiet when nothing happened, and for someone without an agent', () => {
    expect(buildAwayDigest({ ownerId: 'nobody' })).toMatchObject({ agent: null, items: [] });
    const me = person('owner-me', 'Ash');
    const digest = buildAwayDigest({ ownerId: 'owner-me', companionId: 'ash' });
    expect(digest.agent).toEqual({ id: me.id, name: 'Ash' });
    expect(digest.companionId).toBe('ash');
    expect(digest.items).toEqual([]);
  });

  it('surfaces a deal the companion sorted out, with Confirm as the one action', async () => {
    const me = person('owner-me', 'Ash');
    const them = person('owner-them', 'Lena');
    const drill = offer(them.id);

    const { negotiation } = await startNegotiation({
      resourceId: drill.id,
      borrowerAgentId: me.id,
    });

    let digest = buildAwayDigest({ ownerId: 'owner-me' });
    expect(digest.items).toHaveLength(1);
    const item = digest.items[0];
    expect(item.kind).toBe('negotiation');
    expect(item.title).toContain('Cordless Drill');
    expect(item.title).toContain('Lena');
    expect(item.title).toMatch(/sorted out/);
    expect(item.primary).toEqual({
      label: 'Confirm',
      action: { type: 'confirm_negotiation', negotiationId: negotiation.id, agentId: me.id },
    });
    expect(item.secondary?.action).toEqual({
      type: 'open_negotiation',
      negotiationId: negotiation.id,
    });

    // My yes closes it for me; her side now reads as waiting on her.
    const after = confirmNegotiation(negotiation.id, me.id).negotiation;
    expect(['awaiting_confirmation', 'confirmed']).toContain(after.status);
    digest = buildAwayDigest({ ownerId: 'owner-me' });
    expect(digest.items.find((i) => i.kind === 'negotiation')).toBeUndefined();

    const herDigest = buildAwayDigest({ ownerId: 'owner-them' });
    const herItem = herDigest.items.find((i) => i.kind === 'negotiation');
    expect(herItem).toBeDefined();
    expect(herItem!.title).toContain('Ash');
    if (after.status === 'awaiting_confirmation') {
      expect(herItem!.body).toMatch(/already said yes/);
    } else {
      // Both sides confirmed: the deal is done, nothing waits on her.
      expect(herDigest.items.some((i) => i.kind === 'negotiation')).toBe(false);
    }
  });

  it('asks the lender to accept a plain request and to confirm a return', () => {
    const me = person('owner-me', 'Ash');
    const them = person('owner-them', 'Lena');
    const drill = offer(me.id);

    const loan = engine.requestLoan({ resourceId: drill.id, borrowerAgentId: them.id });
    let digest = buildAwayDigest({ ownerId: 'owner-me' });
    expect(digest.items).toHaveLength(1);
    expect(digest.items[0]).toMatchObject({
      kind: 'loan',
      primary: {
        label: 'Accept',
        action: { type: 'loan_transition', loanId: loan.id, transition: 'accept', agentId: me.id },
      },
    });
    expect(digest.items[0].title).toContain('Lena');

    engine.transitionLoan({ loanId: loan.id, action: 'accept', actorAgentId: me.id });
    engine.transitionLoan({ loanId: loan.id, action: 'handover', actorAgentId: me.id });
    engine.transitionLoan({ loanId: loan.id, action: 'return', actorAgentId: them.id });

    digest = buildAwayDigest({ ownerId: 'owner-me' });
    const receiptItem = digest.items.find((i) => i.id === `loan_${loan.id}_receipt`);
    expect(receiptItem).toBeDefined();
    expect(receiptItem!.primary?.action).toEqual({
      type: 'loan_transition',
      loanId: loan.id,
      transition: 'receipt',
      agentId: me.id,
    });
  });

  it('celebrates a completed loan once with a vouch, and drops old ones', () => {
    const me = person('owner-me', 'Ash');
    const them = person('owner-them', 'Lena');
    const drill = offer(them.id);

    const loan = completeLoan(drill.id, me.id, them.id);
    let digest = buildAwayDigest({ ownerId: 'owner-me' });
    const vouchItem = digest.items.find((i) => i.kind === 'vouch');
    expect(vouchItem).toBeDefined();
    expect(vouchItem!.primary).toEqual({
      label: 'Vouch for Lena',
      action: { type: 'vouch', loanId: loan.id, toAgentId: them.id, agentId: me.id },
    });

    engine.vouch({ fromAgentId: me.id, toAgentId: them.id, loanId: loan.id });
    digest = buildAwayDigest({ ownerId: 'owner-me' });
    expect(digest.items.some((i) => i.kind === 'vouch')).toBe(false);

    // A second completed loan whose completion was long ago is not news.
    const oldLoan = completeLoan(drill.id, me.id, them.id);
    const longAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
    updateNodeData(oldLoan.id, { completedAt: longAgo, updatedAt: longAgo });
    digest = buildAwayDigest({ ownerId: 'owner-me' });
    expect(digest.items.some((i) => i.kind === 'vouch')).toBe(false);
  });

  it('reports what the companion found for a need the person expressed', () => {
    const me = person('owner-me', 'Ash');
    const them = person('owner-them', 'Lena');
    offer(them.id, 'Cordless Drill');

    const intent = engine.expressIntent({
      agentId: me.id,
      kind: 'need',
      text: 'cordless drill for shelves',
      tags: ['tools'],
    } as any);

    const digest = buildAwayDigest({ ownerId: 'owner-me' });
    const match = digest.items.find((i) => i.id === `match_${intent.id}`);
    expect(match).toBeDefined();
    expect(match!.kind).toBe('match');
    expect(match!.title).toMatch(/Found .*Cordless Drill|cordless drill for shelves/);
    expect(match!.primary?.action).toEqual({ type: 'navigate', view: 'Loobrary' });

    // An old need is not re-announced.
    const longAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
    updateNodeData(intent.id, { createdAt: longAgo });
    const later = buildAwayDigest({ ownerId: 'owner-me' });
    expect(later.items.some((i) => i.id === `match_${intent.id}`)).toBe(false);
  });

  it('newest first, capped at AWAY_DIGEST_MAX_ITEMS', () => {
    const me = person('owner-me', 'Ash');
    const them = person('owner-them', 'Lena');
    for (let i = 0; i < AWAY_DIGEST_MAX_ITEMS + 3; i += 1) {
      const res = offer(me.id, `Thing ${i}`);
      engine.requestLoan({ resourceId: res.id, borrowerAgentId: them.id });
    }
    const digest = buildAwayDigest({ ownerId: 'owner-me' });
    expect(digest.items).toHaveLength(AWAY_DIGEST_MAX_ITEMS);
    const times = digest.items.map((i) => Date.parse(i.at));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });
});
