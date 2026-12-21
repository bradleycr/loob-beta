// Loobrary trust engine — anti-gaming rules and exact XP/level arithmetic.
// Uses a fresh temporary SQLite file per test.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _resetLoobraryDbForTests } from '../http';
import * as engine from '../engine';
import { appendEvent } from '../db';
import {
  levelForXp,
  LEVELS,
  BASE_XP,
  BORROWER_XP,
  PROOF_BONUS,
  VOUCH_XP,
  DAILY_XP_LOANS,
  PAIR_WINDOW_MAX,
} from '../trust';
import { LoobError, type Loan } from '../types';

let tmpDir: string;
let dbPath: string;
let fileCounter = 0;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loobrary-trust-'));
});

beforeEach(() => {
  fileCounter += 1;
  dbPath = path.join(tmpDir, `trust-${fileCounter}.sqlite`);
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

function makeAgent(ownerId: string, name: string) {
  return engine.registerAgent({ ownerId, name });
}

/** Trust as the API computes it (engine passes the full agent map so owner rules apply). */
function trustOf(agentId: string) {
  return engine.getAgentTrust(agentId);
}

let seq = 0;
function completedEvent(opts: {
  lenderId: string;
  borrowerId: string;
  at: string;
  kind?: 'item' | 'skill' | 'space' | 'service';
  proof?: { method: 'nfc' | 'qr' | 'location' | 'manual'; tagId?: string } | null;
  loanId?: string;
}) {
  seq += 1;
  const loanId = opts.loanId || `loan_synth_${seq}`;
  appendEvent(
    'loan.completed',
    opts.borrowerId,
    {
      loanId,
      resourceId: `res_synth_${seq}`,
      resourceTitle: 'Synthetic resource',
      resourceKind: opts.kind || 'item',
      lenderAgentId: opts.lenderId,
      borrowerAgentId: opts.borrowerId,
      proof: opts.proof ?? null,
    },
    opts.at
  );
  return loanId;
}

function expectLoobError(fn: () => unknown, status: number, code: string) {
  let caught: any;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(LoobError);
  expect(caught.status).toBe(status);
  expect(caught.code).toBe(code);
}

describe('level thresholds', () => {
  it('maps XP to exact levels at every boundary', () => {
    expect(LEVELS.map((l) => [l.level, l.title, l.minXp])).toEqual([
      [1, 'Seed', 0],
      [2, 'Sprout', 30],
      [3, 'Giver', 100],
      [4, 'Host', 240],
      [5, 'Steward', 500],
      [6, 'Patron', 1000],
      [7, 'Luminary', 2000],
      [8, 'Architect', 4000],
    ]);

    const cases: [number, number, string, number | null, number | null][] = [
      // xp, level, title, nextLevelAt, xpToNext
      [0, 1, 'Seed', 30, 30],
      [29, 1, 'Seed', 30, 1],
      [30, 2, 'Sprout', 100, 70],
      [99, 2, 'Sprout', 100, 1],
      [100, 3, 'Giver', 240, 140],
      [239, 3, 'Giver', 240, 1],
      [240, 4, 'Host', 500, 260],
      [500, 5, 'Steward', 1000, 500],
      [1000, 6, 'Patron', 2000, 1000],
      [2000, 7, 'Luminary', 4000, 2000],
      [4000, 8, 'Architect', null, null],
      [9999, 8, 'Architect', null, null],
    ];
    for (const [xp, level, title, nextLevelAt, xpToNext] of cases) {
      const info = levelForXp(xp);
      expect({ xp, level: info.level, title: info.title, nextLevelAt: info.nextLevelAt, xpToNext: info.xpToNext }).toEqual({
        xp,
        level,
        title,
        nextLevelAt,
        xpToNext,
      });
    }
    expect(levelForXp(5000).progress).toBe(1);
    expect(levelForXp(65).progress).toBeCloseTo(35 / 70, 10);
  });

  it('exposes the documented XP constants', () => {
    expect(BASE_XP).toEqual({ item: 25, skill: 30, space: 35, service: 25 });
    expect(BORROWER_XP).toBe(8);
    expect(PROOF_BONUS).toBe(10);
    expect(VOUCH_XP).toBe(5);
    expect(DAILY_XP_LOANS).toBe(5);
    expect(PAIR_WINDOW_MAX).toBe(3);
  });
});

describe('anti-gaming: same owner and self loans', () => {
  it('rejects self-loans at the engine level', () => {
    const a = makeAgent('owner-shared', 'Alice Agent');
    const res = engine.offerResource({ agentId: a.id, kind: 'item', title: 'Kayak' });

    expectLoobError(
      () => engine.requestLoan({ resourceId: res.id, borrowerAgentId: a.id }),
      400,
      'self_loan'
    );
  });

  it('rejects loans between two agents of the same owner', () => {
    const a = makeAgent('owner-shared', 'Alice Agent');
    const b = makeAgent('owner-shared', 'Alice Second Agent');
    const res = engine.offerResource({ agentId: a.id, kind: 'item', title: 'Kayak' });

    expectLoobError(
      () => engine.requestLoan({ resourceId: res.id, borrowerAgentId: b.id }),
      400,
      'same_owner_loan'
    );
  });

  it('awards 0 XP even if a same-owner completion exists in the ledger', () => {
    const a = makeAgent('owner-shared', 'Owner Main');
    const b = makeAgent('owner-shared', 'Owner Alt');

    completedEvent({
      lenderId: a.id,
      borrowerId: b.id,
      at: '2026-12-01T10:00:00.000Z',
      proof: { method: 'qr', tagId: 'qr-1' }, // proof bonus must not leak through a capped loan
    });

    const lenderTrust = trustOf(a.id);
    expect(lenderTrust.xp).toBe(0);
    expect(lenderTrust.level.level).toBe(1);
    expect(lenderTrust.entries).toHaveLength(1);
    expect(lenderTrust.entries[0]).toMatchObject({
      xp: 0,
      capped: true,
      role: 'giver',
      capReason: expect.stringMatching(/same owner/),
    });
    expect(lenderTrust.totals.xpBearingLoans).toBe(0);

    const borrowerTrust = trustOf(b.id);
    expect(borrowerTrust.xp).toBe(0);
    expect(borrowerTrust.entries[0]).toMatchObject({
      xp: 0,
      capped: true,
      role: 'borrower',
      capReason: expect.stringMatching(/same owner/),
    });
  });

  it('awards 0 XP for a self-loan event in the ledger', () => {
    const a = makeAgent('owner-self', 'Self Agent');
    completedEvent({ lenderId: a.id, borrowerId: a.id, at: '2026-12-01T10:00:00.000Z' });

    const trust = trustOf(a.id);
    expect(trust.xp).toBe(0);
    expect(trust.entries.every((e) => e.xp === 0)).toBe(true);
    expect(trust.totals.xpBearingLoans).toBe(0);
  });
});

describe('anti-gaming: repeat counterparty diminishing returns', () => {
  it('scales 100% / 60% / 40% / 0% within a rolling 30-day window', () => {
    const lender = makeAgent('owner-lender', 'Lender');
    const borrower = makeAgent('owner-borrower', 'Borrower');

    const times = [
      '2026-12-01T10:00:00.000Z',
      '2026-12-01T11:00:00.000Z',
      '2026-12-01T12:00:00.000Z',
      '2026-12-01T13:00:00.000Z',
    ];
    for (const at of times) {
      completedEvent({ lenderId: lender.id, borrowerId: borrower.id, at });
    }

    const lenderTrust = trustOf(lender.id);
    // 25*1 + round(25*0.6)=15 + round(25*0.4)=10 + 0 = 50
    expect(lenderTrust.entries.map((e) => e.xp)).toEqual([25, 15, 10, 0]);
    expect(lenderTrust.xp).toBe(50);
    expect(lenderTrust.level).toMatchObject({ level: 2, title: 'Sprout', xpToNext: 50 });
    expect(lenderTrust.entries.map((e) => Boolean(e.capped))).toEqual([false, true, true, true]);
    expect(lenderTrust.entries[1].capReason).toMatch(/×0\.6/);
    expect(lenderTrust.entries[2].capReason).toMatch(/×0\.4/);
    expect(lenderTrust.entries[3].capReason).toMatch(/already 3 loans with this counterparty/);
    expect(lenderTrust.totals).toMatchObject({
      loansGiven: 4,
      loansTaken: 0,
      distinctCounterparties: 1,
      completedLoans: 4,
      xpBearingLoans: 3,
    });

    const borrowerTrust = trustOf(borrower.id);
    // 8 + round(8*0.6)=5 + round(8*0.4)=3 + 0 = 16
    expect(borrowerTrust.entries.map((e) => e.xp)).toEqual([8, 5, 3, 0]);
    expect(borrowerTrust.xp).toBe(16);
    expect(borrowerTrust.level).toMatchObject({ level: 1, title: 'Seed', xpToNext: 14 });
  });

  it('counts nothing for the 4th+ loan but does not consume a daily XP slot', () => {
    const lender = makeAgent('owner-lender', 'Lender');
    const friend = makeAgent('owner-friend', 'Friend');
    const other = makeAgent('owner-other', 'Other');

    // 3 XP-bearing loans with the same friend + 1 capped fourth.
    for (let i = 0; i < 4; i++) {
      completedEvent({
        lenderId: lender.id,
        borrowerId: friend.id,
        at: `2026-12-01T1${i}:00:00.000Z`,
      });
    }
    // A distinct counterparty on the same day still earns full 25 XP.
    completedEvent({ lenderId: lender.id, borrowerId: other.id, at: '2026-12-01T15:00:00.000Z' });

    const trust = trustOf(lender.id);
    expect(trust.entries.map((e) => e.xp)).toEqual([25, 15, 10, 0, 25]);
    expect(trust.xp).toBe(75);
    expect(trust.totals.xpBearingLoans).toBe(4);
  });
});

describe('anti-gaming: daily XP cap (5 XP-bearing completions per agent per UTC day)', () => {
  it('grants XP for the first five bearing completions, then 0 on the sixth', () => {
    const lender = makeAgent('owner-lender', 'Lender');
    const borrowers = Array.from({ length: 7 }, (_, i) =>
      makeAgent(`owner-borrower-${i}`, `Borrower ${i}`)
    );

    // Six completions on 2026-12-01 UTC, each with a distinct counterparty.
    const day1Times = [
      '2026-12-01T10:00:00.000Z',
      '2026-12-01T11:00:00.000Z',
      '2026-12-01T12:00:00.000Z',
      '2026-12-01T13:00:00.000Z',
      '2026-12-01T14:00:00.000Z',
      '2026-12-01T23:59:59.000Z',
    ];
    day1Times.forEach((at, i) => {
      completedEvent({
        lenderId: lender.id,
        borrowerId: borrowers[i].id,
        at,
        // Proof on the capped 6th loan must NOT add +10 bonus.
        proof: i === 5 ? { method: 'qr', tagId: 'qr-cap' } : undefined,
      });
    });

    const afterDay1 = trustOf(lender.id);
    expect(afterDay1.entries.map((e) => e.xp)).toEqual([25, 25, 25, 25, 25, 0]);
    expect(afterDay1.xp).toBe(125);
    expect(afterDay1.level).toMatchObject({
      level: 3,
      title: 'Giver',
      minXp: 100,
      nextLevelAt: 240,
      xpToNext: 115,
    });
    expect(afterDay1.entries[5]).toMatchObject({
      xp: 0,
      capped: true,
      capReason: expect.stringMatching(/daily cap \(5 trust-bearing loans\/day\)/),
    });
    expect(afterDay1.totals).toMatchObject({
      loansGiven: 6,
      completedLoans: 6,
      xpBearingLoans: 5,
      distinctCounterparties: 6,
    });

    // One second after UTC midnight (2026-12-02) the cap resets.
    completedEvent({
      lenderId: lender.id,
      borrowerId: borrowers[6].id,
      at: '2026-12-02T00:00:00.000Z',
    });

    const afterDay2 = trustOf(lender.id);
    expect(afterDay2.entries.map((e) => e.xp)).toEqual([25, 25, 25, 25, 25, 0, 25]);
    expect(afterDay2.xp).toBe(150);
    expect(afterDay2.level).toMatchObject({ level: 3, title: 'Giver', xpToNext: 90 });
    expect(afterDay2.totals.xpBearingLoans).toBe(6);
  });

  it('caps the borrower independently of the lender and per agent', () => {
    const lender = makeAgent('owner-lender', 'Lender');
    const borrower = makeAgent('owner-borrower', 'Borrower');

    // Six distinct lenders give this one borrower a resource on the same day.
    for (let i = 0; i < 6; i++) {
      const otherLender = makeAgent(`owner-l${i}`, `Lender ${i}`);
      completedEvent({
        lenderId: otherLender.id,
        borrowerId: borrower.id,
        at: `2026-12-03T0${i}:00:00.000Z`,
      });
    }

    const borrowerTrust = trustOf(borrower.id);
    // borrower base 8, no proof: 5 x 8 = 40, sixth capped at 0.
    expect(borrowerTrust.entries.map((e) => e.xp)).toEqual([8, 8, 8, 8, 8, 0]);
    expect(borrowerTrust.xp).toBe(40);
    expect(borrowerTrust.entries[5].capReason).toMatch(/daily cap/);
    expect(borrowerTrust.totals.loansTaken).toBe(6);
    expect(borrowerTrust.totals.xpBearingLoans).toBe(5);

    // The original lender was not a party to those loans and keeps 0 XP.
    expect(trustOf(lender.id).xp).toBe(0);
  });
});

describe('anti-gaming: vouch rules through the engine', () => {
  function completeLoan(
    lenderId: string,
    borrowerId: string,
    resourceId: string,
    existingLoanId?: string
  ): Loan {
    const loan = existingLoanId
      ? engine.getLoan(existingLoanId)
      : engine.requestLoan({ resourceId, borrowerAgentId: borrowerId });
    engine.transitionLoan({ loanId: loan.id, action: 'accept', actorAgentId: lenderId });
    engine.transitionLoan({ loanId: loan.id, action: 'handover', actorAgentId: lenderId });
    engine.transitionLoan({ loanId: loan.id, action: 'return', actorAgentId: borrowerId });
    return engine.transitionLoan({ loanId: loan.id, action: 'receipt', actorAgentId: lenderId });
  }

  it('requires a completed loan and a counterparty, and grants +5 once per pair per 30 days', () => {
    const a = makeAgent('owner-a', 'Alice');
    const b = makeAgent('owner-b', 'Bob');
    const c = makeAgent('owner-c', 'Charlie');

    const r1 = engine.offerResource({ agentId: a.id, kind: 'item', title: 'Toolbox' });
    const pending = engine.requestLoan({ resourceId: r1.id, borrowerAgentId: b.id });

    expectLoobError(
      () => engine.vouch({ fromAgentId: b.id, toAgentId: a.id, loanId: pending.id }),
      409,
      'loan_not_completed'
    );

    const completed1 = completeLoan(a.id, b.id, r1.id, pending.id);

    expectLoobError(
      () => engine.vouch({ fromAgentId: c.id, toAgentId: a.id, loanId: completed1.id }),
      403,
      'not_counterparty'
    );
    expectLoobError(
      () => engine.vouch({ fromAgentId: a.id, toAgentId: a.id, loanId: completed1.id }),
      403,
      'not_counterparty'
    );

    // First loan: 25 XP; vouch adds 5 -> 30.
    engine.vouch({ fromAgentId: b.id, toAgentId: a.id, loanId: completed1.id });
    expect(engine.getAgentTrust(a.id).xp).toBe(30);

    expectLoobError(
      () => engine.vouch({ fromAgentId: b.id, toAgentId: a.id, loanId: completed1.id }),
      409,
      'already_vouched'
    );

    // Second completed loan with same pair: lender gets 15 (repeat ×0.6), vouch earns 0 (already vouched by pair in 30 days).
    const r2 = engine.offerResource({ agentId: a.id, kind: 'item', title: 'Saw' });
    const completed2 = completeLoan(a.id, b.id, r2.id);
    expect(engine.getAgentTrust(a.id).entries.map((e) => [e.type, e.xp])).toEqual([
      ['loan', 25],
      ['vouch', 5],
      ['loan', 15],
    ]);

    engine.vouch({ fromAgentId: b.id, toAgentId: a.id, loanId: completed2.id });
    const trust = engine.getAgentTrust(a.id);
    expect(trust.entries.map((e) => [e.type, e.xp])).toEqual([
      ['loan', 25],
      ['vouch', 5],
      ['loan', 15],
      ['vouch', 0],
    ]);
    expect(trust.xp).toBe(45);
    expect(trust.level).toMatchObject({ level: 2, title: 'Sprout', xpToNext: 55 });
    expect(trust.entries[3]).toMatchObject({
      type: 'vouch',
      xp: 0,
      capped: true,
      counterparty: b.id,
      loanId: completed2.id,
      capReason: expect.stringMatching(/already vouched by this counterparty/),
    });
    expect(trust.totals.vouchesReceived).toBe(1);

    // Borrower earned 8 + round(8*0.6)=5 = 13, and vouching gave them nothing.
    expect(engine.getAgentTrust(b.id).xp).toBe(13);
  });

  it('awards proof bonus only for non-manual proof and only when the loan is not capped', () => {
    const lender = makeAgent('owner-lender', 'Lender');
    const b1 = makeAgent('owner-b1', 'B1');
    const b2 = makeAgent('owner-b2', 'B2');
    const b3 = makeAgent('owner-b3', 'B3');

    // qr proof: 25 + 10 = 35
    completedEvent({
      lenderId: lender.id,
      borrowerId: b1.id,
      at: '2026-12-04T10:00:00.000Z',
      proof: { method: 'qr', tagId: 'qr-1' },
    });
    // manual proof: no bonus, stays 25
    completedEvent({
      lenderId: lender.id,
      borrowerId: b2.id,
      at: '2026-12-04T11:00:00.000Z',
      proof: { method: 'manual' },
    });
    // no proof: 25
    completedEvent({
      lenderId: lender.id,
      borrowerId: b3.id,
      at: '2026-12-04T12:00:00.000Z',
    });

    const trust = trustOf(lender.id);
    expect(trust.entries.map((e) => e.xp)).toEqual([35, 25, 25]);
    expect(trust.xp).toBe(85);
    expect(trust.level).toMatchObject({ level: 2, title: 'Sprout', xpToNext: 15 });
    expect(trust.entries[0].reason).toMatch(/\(\+10 proof of presence\)/);
    expect(trust.entries[1].reason).not.toMatch(/proof of presence/);
  });
});
