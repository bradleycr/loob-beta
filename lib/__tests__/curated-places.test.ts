// The curated places step inserts each shipped place once, by fixed id, through
// createLoobricate (real store + local file DB), and never recreates one that
// was already handled.
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.mock('../../lib/loobrary/engine', () => ({
  registerCommunity: jest.fn((input: any) => ({
    id: `com_${input?.loobricateId || 'test'}`,
    name: input?.name || 'community',
    loobricateId: input?.loobricateId,
  })),
}));

jest.mock('../../lib/loobrary/blob-store', () => ({
  runWithBlobGraph: (fn: () => any) => fn(),
}));

import {
  CURATED_PLACES,
  ensureCuratedPlaces,
  ensureCuratedPlacesOnce,
  resetCuratedPlacesMemoForTests,
} from '../loobrary/curatedPlaces';
import { getDb } from '../db/index';
import * as engine from '../loobrary/engine';

let dir: string;

function freshDataDir(): void {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loob-curated-'));
  process.env.LOOB_DATA_DIR = dir;
  process.env.LOOB_DB = 'local';
  delete process.env.BLOB_READ_WRITE_TOKEN;
  resetCuratedPlacesMemoForTests();
}

async function rows(): Promise<any[]> {
  const db = getDb() as any;
  const coll = await db.collection('usersandloobricates');
  return coll.find({ dataType: 'loobricate' }).toArray();
}

async function ledger(): Promise<any[]> {
  const db = getDb() as any;
  const coll = await db.collection('curatedplaceseeds');
  return coll.find({}).toArray();
}

beforeEach(() => {
  freshDataDir();
  (engine.registerCommunity as jest.Mock).mockClear();
});

test('the curated file holds the two real places with fixed ids', () => {
  expect(CURATED_PLACES.map((p) => p.id)).toEqual([
    'loob-place-futura-house',
    'loob-place-foresight-berlin-node',
  ]);
  const futura = CURATED_PLACES[0];
  expect(futura).toMatchObject({
    name: 'Futura House',
    type: 'venue',
    addressLine1: 'Paul-Lincke-Ufer 39-40',
    city: '10999 Berlin',
    latitude: 52.4961587,
    longitude: 13.4222515,
    website: 'https://www.futura.house',
    joinPolicy: 'open',
  });
  const node = CURATED_PLACES[1];
  expect(node).toMatchObject({
    name: 'Foresight Berlin Node',
    type: 'venue',
    addressLine1: 'Lohmühlenstraße 65',
    city: '12435 Berlin',
    latitude: 52.4940361,
    longitude: 13.4462696,
    website: 'https://foresight.org',
    joinPolicy: 'open',
  });
});

test('first run inserts both places through createLoobricate and registers their communities', async () => {
  const result = await ensureCuratedPlaces();
  expect(result.failed).toEqual([]);
  expect(result.inserted.sort()).toEqual([
    'loob-place-foresight-berlin-node',
    'loob-place-futura-house',
  ]);

  const stored = await rows();
  expect(stored.map((r) => r._id).sort()).toEqual([
    'loob-place-foresight-berlin-node',
    'loob-place-futura-house',
  ]);
  const futura = stored.find((r) => r._id === 'loob-place-futura-house');
  expect(futura).toMatchObject({
    name: 'Futura House',
    type: 'venue',
    dataType: 'loobricate',
    isLoobricate: true,
    addedBy: 'loob',
    website: 'https://www.futura.house',
    addressLine1: 'Paul-Lincke-Ufer 39-40',
    city: '10999 Berlin',
    latitude: 52.4961587,
    longitude: 13.4222515,
    joinPolicy: 'open',
    members: [],
    admins: [],
  });
  expect(futura.email).toBeUndefined();
  expect(futura.adminUsername).toBeUndefined();
  expect(futura.profilePhoto).toBeTruthy();

  // Same createLoobricate path as real ones: a Loobrary community per place.
  expect((engine.registerCommunity as jest.Mock).mock.calls.map((c) => c[0].loobricateId).sort()).toEqual([
    'loob-place-foresight-berlin-node',
    'loob-place-futura-house',
  ]);

  expect((await ledger()).map((d) => d._id).sort()).toEqual([
    'loob-place-foresight-berlin-node',
    'loob-place-futura-house',
  ]);
});

test('repeat runs are no-ops: no duplicates, no rewrites', async () => {
  await ensureCuratedPlaces();
  const before = await rows();

  const second = await ensureCuratedPlaces();
  expect(second.inserted).toEqual([]);
  expect(second.skipped.sort()).toEqual([
    'loob-place-foresight-berlin-node',
    'loob-place-futura-house',
  ]);
  const third = await ensureCuratedPlaces();
  expect(third.inserted).toEqual([]);

  const after = await rows();
  expect(after).toHaveLength(before.length);
  expect(after).toEqual(before);
});

test('never overwrites an existing record, and leaves other records alone', async () => {
  const db = getDb() as any;
  const coll = await db.collection('usersandloobricates');
  await coll.insertOne({
    _id: 'loob-place-futura-house',
    name: 'Futura House (admin edited)',
    dataType: 'loobricate',
    admins: ['user-a'],
    members: ['user-a'],
  });
  await coll.insertOne({ _id: 'user-a', dataType: 'userAccount', email: 'ada@example.com' });

  const result = await ensureCuratedPlaces();
  expect(result.failed).toEqual([]);
  expect(result.inserted).toEqual(['loob-place-foresight-berlin-node']);

  const futura = await coll.findOne({ _id: 'loob-place-futura-house' });
  expect(futura.name).toBe('Futura House (admin edited)');
  expect(futura.admins).toEqual(['user-a']);
  const user = await coll.findOne({ _id: 'user-a' });
  expect(user).toEqual({ _id: 'user-a', dataType: 'userAccount', email: 'ada@example.com' });
  // Preexisting rows are marked handled so a later admin delete sticks.
  expect((await ledger()).find((d) => d._id === 'loob-place-futura-house')?.status).toBe('preexisting');
});

test('does not recreate a place an admin deleted', async () => {
  await ensureCuratedPlaces();
  const db = getDb() as any;
  const coll = await db.collection('usersandloobricates');
  await coll.deleteOne({ _id: 'loob-place-futura-house' });
  expect((await rows()).map((r) => r._id)).toEqual(['loob-place-foresight-berlin-node']);

  const result = await ensureCuratedPlaces();
  expect(result.inserted).toEqual([]);
  expect(result.skipped).toContain('loob-place-futura-house');
  expect((await rows()).map((r) => r._id)).toEqual(['loob-place-foresight-berlin-node']);
});

test('two racing runs create each place exactly once', async () => {
  const [a, b] = await Promise.all([ensureCuratedPlaces(), ensureCuratedPlaces()]);
  expect(a.failed).toEqual([]);
  expect(b.failed).toEqual([]);
  const stored = await rows();
  expect(stored.map((r) => r._id).sort()).toEqual([
    'loob-place-foresight-berlin-node',
    'loob-place-futura-house',
  ]);
  expect(a.inserted.length + b.inserted.length).toBe(2);
});

test('ensureCuratedPlacesOnce does the work once per process', async () => {
  const first = ensureCuratedPlacesOnce();
  const second = ensureCuratedPlacesOnce();
  expect(first).toBe(second);
  const result = await first;
  expect(result.inserted).toHaveLength(2);
  const again = await ensureCuratedPlacesOnce();
  expect(again).toBe(result);
  expect((await rows())).toHaveLength(2);
  expect((engine.registerCommunity as jest.Mock).mock.calls).toHaveLength(2);
});

test('ensureCuratedPlacesOnce forgets a run where an insert failed, and retries on the next request', async () => {
  const register = engine.registerCommunity as jest.Mock;
  const healthy = register.getMockImplementation()!;
  register.mockImplementation(() => {
    throw new Error('engine unavailable');
  });

  const first = await ensureCuratedPlacesOnce();
  // createLoobricate got as far as the row, then failed: nothing was marked
  // handled. Drop the half-made rows so the retry has to insert from scratch.
  expect(first.failed.sort()).toEqual([
    'loob-place-foresight-berlin-node',
    'loob-place-futura-house',
  ]);
  expect(first.inserted).toEqual([]);
  const db = getDb() as any;
  const coll = await db.collection('usersandloobricates');
  for (const row of await rows()) await coll.deleteOne({ _id: row._id });
  expect(await ledger()).toEqual([]);
  register.mockImplementation(healthy);

  // The memo was dropped, so the next request does the work again instead of
  // replaying the failed result for the life of the process.
  const second = await ensureCuratedPlacesOnce();
  expect(second.failed).toEqual([]);
  expect(second.inserted.sort()).toEqual([
    'loob-place-foresight-berlin-node',
    'loob-place-futura-house',
  ]);
  expect((await rows()).map((r) => r._id).sort()).toEqual([
    'loob-place-foresight-berlin-node',
    'loob-place-futura-house',
  ]);

  // Once a run succeeded, it is memoised as before.
  expect(await ensureCuratedPlacesOnce()).toBe(second);
});
