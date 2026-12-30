// Companion leveling: agreements, confirmations, anti-gaming, and the feed into personal trust.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _resetLoobraryDbForTests } from '../http';
import * as engine from '../engine';
import { appendEvent } from '../db';
import {
  COMPANION_FEED_RATIO,
  NEGOTIATION_AGREED_XP,
  NEGOTIATION_CONFIRMED_XP,
  companionFeedXp,
  companionLevelForXp,
} from '../companionTrust';
import { BORROWER_XP, BASE_XP } from '../trust';

let tmpDir: string;
let dbPath: string;
let fileCounter = 0;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loobrary-companion-trust-'));
});

beforeEach(() => {
  fileCounter += 1;
  dbPath = path.join(tmpDir, `companion-${fileCounter}.sqlite`);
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

function makeAgent(ownerId: string, name: string, companionId: string) {
  return engine.registerAgent({ ownerId, name, companionId });
}

describe('companion trust', () => {
  it('keeps sharing worth at least twice a completed borrow', () => {
    expect(Math.min(...Object.values(BASE_XP))).toBeGreaterThanOrEqual(BORROWER_XP * 2);
  });

  it('starts every companion as a Cub', () => {
    expect(companionLevelForXp(0)).toMatchObject({ level: 1, title: 'Cub', xpToNext: 20 });
    expect(companionLevelForXp(20)).toMatchObject({ level: 2, title: 'Helper' });
  });

  it('levels a companion when the two agents agree, then again when both confirm', () => {
    const ash = makeAgent('owner-ash', 'Bradster', 'ash');
    const other = makeAgent('owner-other', 'Omar', 'scout');

    appendEvent(
      'negotiation.started',
      ash.id,
      {
        negotiationId: 'neg_1',
        borrowerAgentId: ash.id,
        lenderAgentId: other.id,
        borrowerCompanionId: 'ash',
        lenderCompanionId: 'scout',
      },
      '2026-12-01T10:00:00.000Z'
    );

    let trust = engine.getAgentTrust(ash.id);
    const ashAfterAgree = trust.companions.find((c) => c.companionId === 'ash');
    expect(ashAfterAgree?.xp).toBe(NEGOTIATION_AGREED_XP);
    expect(ashAfterAgree?.dealsAgreed).toBe(1);
    expect(trust.companionFeedXp).toBe(Math.floor(NEGOTIATION_AGREED_XP * COMPANION_FEED_RATIO));
    expect(trust.xp).toBe(trust.companionFeedXp);

    appendEvent(
      'negotiation.confirmed',
      ash.id,
      {
        negotiationId: 'neg_1',
        borrowerAgentId: ash.id,
        lenderAgentId: other.id,
        borrowerCompanionId: 'ash',
        lenderCompanionId: 'scout',
      },
      '2026-12-01T11:00:00.000Z'
    );

    trust = engine.getAgentTrust(ash.id);
    const ashAfterConfirm = trust.companions.find((c) => c.companionId === 'ash');
    expect(ashAfterConfirm?.xp).toBe(NEGOTIATION_AGREED_XP + NEGOTIATION_CONFIRMED_XP);
    expect(ashAfterConfirm?.dealsConfirmed).toBe(1);
    expect(companionFeedXp(trust.companions)).toBe(trust.companionFeedXp);
  });

  it('blocks a borrow when the listing asks for a higher trust level', () => {
    const lender = makeAgent('owner-lender', 'Lender', 'scout');
    const borrower = makeAgent('owner-borrower', 'Borrower', 'ash');
    const res = engine.offerResource({
      agentId: lender.id,
      kind: 'item',
      title: 'Ladder',
      minTrustLevel: 2,
    });
    expect(res.minTrustLevel).toBe(2);
    expect(() => engine.requestLoan({ resourceId: res.id, borrowerAgentId: borrower.id })).toThrow(
      /Sprout and above/
    );
  });

  it('awards no companion XP for deals between the same owner', () => {
    const a = makeAgent('owner-shared', 'Main', 'ash');
    const b = makeAgent('owner-shared', 'Alt', 'logis');
    appendEvent(
      'negotiation.started',
      a.id,
      {
        negotiationId: 'neg_same',
        borrowerAgentId: a.id,
        lenderAgentId: b.id,
        borrowerCompanionId: 'ash',
        lenderCompanionId: 'logis',
      },
      '2026-12-01T10:00:00.000Z'
    );
    const trust = engine.getAgentTrust(a.id);
    expect(trust.companions.find((c) => c.companionId === 'ash')?.xp).toBe(0);
    expect(trust.companionFeedXp).toBe(0);
  });
});
