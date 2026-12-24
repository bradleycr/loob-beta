// Venue Loobricates: invite-only join gate and the house gear flag.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _resetLoobraryDbForTests } from '../http';
import * as engine from '../engine';
import { joinLoobricate } from '../loobricates';
import { LoobError } from '../types';

const mockRows: Record<string, any> = {
  com_monastery: {
    _id: 'com_monastery',
    dataType: 'loobricate',
    name: 'The Monastery',
    type: 'venue',
    joinPolicy: 'invite',
    admins: ['owner-admin'],
    members: ['owner-admin'],
    profilePhoto: 'https://example.test/monastery.png',
  },
  com_open_hall: {
    _id: 'com_open_hall',
    dataType: 'loobricate',
    name: 'Open Hall',
    type: 'venue',
    admins: ['owner-admin'],
    members: ['owner-admin'],
    profilePhoto: 'https://example.test/hall.png',
  },
};

jest.mock('../../db/index', () => ({
  getDb: () => ({
    collection: async (name: string) => {
      if (name !== 'usersandloobricates') throw new Error(`unexpected collection ${name}`);
      return {
        findOne: async (query: any) => {
          if (query?.dataType === 'loobricate') return mockRows[query._id] || null;
          return null;
        },
        updateOne: async (query: any, update: any) => {
          const doc = mockRows[query._id];
          if (doc && update?.$set) Object.assign(doc, update.$set);
          return { matchedCount: doc ? 1 : 0 };
        },
      };
    },
  }),
}));

let tmpDir: string;
let fileCounter = 0;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loobrary-venue-'));
});

beforeEach(() => {
  fileCounter += 1;
  _resetLoobraryDbForTests(path.join(tmpDir, `venue-${fileCounter}.sqlite`));
});

afterEach(() => {
  _resetLoobraryDbForTests();
});

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('invite-only Loobricates', () => {
  it('turns a stranger away from an invite-only Loobricate', async () => {
    await expect(
      joinLoobricate({ loobricateId: 'com_monastery', ownerId: 'owner-stranger', name: 'Sam' })
    ).rejects.toMatchObject({ status: 403, code: 'invite_only' });
    expect(mockRows.com_monastery.members).toEqual(['owner-admin']);
  });

  it('lets an admin of the Loobricate join', async () => {
    const joined = await joinLoobricate({
      loobricateId: 'com_monastery',
      ownerId: 'owner-admin',
      name: 'Ada',
    });
    expect(joined.loobricate?.joinPolicy).toBe('invite');
  });

  it('leaves open Loobricates joinable by anyone', async () => {
    const joined = await joinLoobricate({
      loobricateId: 'com_open_hall',
      ownerId: 'owner-stranger',
      name: 'Sam',
    });
    expect(joined.loobricate?.joinPolicy).toBe('open');
    expect(mockRows.com_open_hall.members).toContain('owner-stranger');
  });
});

describe('house gear', () => {
  it('marks a resource offered as house gear and leaves the flag off otherwise', () => {
    const keeper = engine.registerAgent({ ownerId: 'owner-keeper', name: 'Keeper', kind: 'person' });
    const speakers = engine.offerResource({
      agentId: keeper.id,
      kind: 'item',
      title: 'PA speakers',
      houseGear: true,
    });
    expect(speakers.houseGear).toBe(true);
    expect(engine.listResources({ q: 'PA speakers' })[0]?.houseGear).toBe(true);

    const drill = engine.offerResource({ agentId: keeper.id, kind: 'item', title: 'Drill' });
    expect(drill.houseGear).toBeUndefined();
    expect(engine.listResources({ q: 'Drill' })[0]?.houseGear).toBeUndefined();
  });

  it('keeps the invite-only error a LoobError with a readable message', async () => {
    try {
      await joinLoobricate({ loobricateId: 'com_monastery', ownerId: 'owner-stranger', name: 'Sam' });
      throw new Error('expected join to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(LoobError);
      expect((error as LoobError).message).toContain('invite only');
    }
  });
});
