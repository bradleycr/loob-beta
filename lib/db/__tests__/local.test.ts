// Tests for the local file-backed document store (lib/db/local.ts).
import { LocalDB } from '../local';
import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

describe('LocalDB', () => {
  let dir: string;
  let prevDir: string | undefined;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loob-db-'));
    prevDir = process.env.LOOB_DATA_DIR;
    process.env.LOOB_DATA_DIR = dir;
  });

  afterAll(() => {
    if (prevDir === undefined) delete process.env.LOOB_DATA_DIR;
    else process.env.LOOB_DATA_DIR = prevDir;
  });

  test('insert, query, update, vector search, persistence', async () => {
    const db = new LocalDB();
    const col = await db.collection('test');


const r1 = await col.insertOne({ _id: 'a', name: 'Alpha', tags: ['x', 'y'], score: 1, nested: { city: 'Berlin' } });
assert.strictEqual(r1.acknowledged, true);

const r2 = await col.insertMany([{ _id: 'b', name: 'Beta', tags: ['y'], score: 2, nested: { city: 'Paris' }, $vector: [1, 0, 0] }, { _id: 'c', name: 'Gamma', score: 3, $vector: [0, 1, 0] }]);

assert.strictEqual((await col.findOne({ _id: 'a' }))?.name, 'Alpha');

assert.strictEqual((await col.find({ score: { $gte: 2, $lt: 3 } }).toArray()).length, 1);
assert.strictEqual((await col.find({ tags: { $in: ['x'] } }).toArray()).length, 1);
assert.strictEqual((await col.find({ missing: { $exists: false } }).toArray()).length, 3);
assert.strictEqual((await col.find({ $or: [{ name: { $regex: '^al', $options: 'i' } }, { _id: 'c' }] }).toArray()).length, 2);
assert.strictEqual((await col.find({ 'nested.city': 'Berlin' }).toArray()).length, 1);
assert.strictEqual((await col.find({ name: { $ne: 'Alpha' } }).toArray()).length, 2);
assert.strictEqual((await col.find({ $and: [{ score: { $gt: 1 } }, { score: { $lte: 2 } }] }).toArray()).length, 1);

const sorted = await col.find({}, { sort: { score: -1 }, limit: 2, skip: 1, projection: { name: 1 } }).toArray();
assert.deepStrictEqual(sorted.map((d: any) => d.name), ['Beta', 'Alpha']);
assert.strictEqual(sorted[0].score, undefined);

const u = await col.updateOne({ _id: 'a' }, { $set: { score: 10 }, $unset: { tags: '' } });
assert.strictEqual(u.modifiedCount, 1);
const a2 = await col.findOne({ _id: 'a' });
assert.strictEqual((a2 as any).score, 10);
assert.strictEqual((a2 as any).tags, undefined);

await col.updateOne({ _id: 'a' }, { $addToSet: { tags: 'z' } });
await col.updateOne({ _id: 'a' }, { $addToSet: { tags: 'z' } });
assert.deepStrictEqual(((await col.findOne({ _id: 'a' })) as any).tags, ['z']);
const up = await col.updateOne({ _id: 'zz' }, { $set: { name: 'Upserted' } }, { upsert: true });
assert.ok(up.upsertedId);
assert.strictEqual((await col.findOne({ _id: 'zz' }))?.name, 'Upserted');

const um = await col.updateMany({}, { $set: { seen: true } });
assert.strictEqual(um.modifiedCount, 4);

const vs = await col.find({}, { sort: { $vector: [1, 0, 0] }, limit: 2, includeSimilarity: true }).toArray();
assert.strictEqual(vs[0]._id, 'b');
assert.ok(typeof vs[0]._similarity === 'number');
assert.ok(typeof vs[0].$similarity === 'number');

const cur = col.find({ _id: 'a' });
const n1 = await cur.next();
const n2 = await cur.next();
assert.strictEqual(n1?.name, 'Alpha'); assert.strictEqual(n2, null);

assert.strictEqual(await col.countDocuments({ seen: true }), 4);
assert.strictEqual(await col.count({ seen: true }), 4);
assert.strictEqual((await col.deleteOne({ _id: 'zz' })).deletedCount, 1);

const db2 = new LocalDB();
assert.strictEqual(((await (await db2.collection('test')).findOne({ _id: 'a' })) as any).score, 10);

const names = await db.listCollections();
assert.ok(names.some((c: any) => c.name === 'test'));
await db.dropCollection('test');
assert.strictEqual((await (await db.collection('test')).find({}).toArray()).length, 0);

// concurrency: 25 parallel inserts must all land
const col2 = await db.collection('par');
await Promise.all(Array.from({ length: 25 }, (_, i) => col2.insertOne({ _id: `p${i}`, i })));
assert.strictEqual(await col2.countDocuments({}), 25);

  });
});