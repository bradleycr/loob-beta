// BlobDB — production document store, exercised against an in-memory Blob fake.

import { BlobCollection, BlobDB, BlobCursor } from '../blob';

jest.mock('@vercel/blob', () => {
  class BlobPreconditionFailedError extends Error {
    constructor(message = 'precondition_failed') {
      super(message);
      this.name = 'BlobPreconditionFailedError';
    }
  }
  const store = new Map<string, { body: string; etag: string }>();
  let counter = 0;
  const conflict = () => new BlobPreconditionFailedError('precondition_failed');
  const api = {
    BlobPreconditionFailedError,
    async get(pathname: string) {
      const item = store.get(pathname);
      if (!item) return null;
      return {
        statusCode: 200,
        stream: new Response(item.body).body,
        headers: new Headers(),
        blob: { pathname, etag: item.etag, size: item.body.length, uploadedAt: new Date(), url: '', downloadUrl: '' },
      };
    },
    async put(pathname: string, body: any, options: any = {}) {
      const existing = store.get(pathname);
      if (options.ifMatch) {
        if (!existing || existing.etag !== options.ifMatch) throw conflict();
      } else if (existing && !options.allowOverwrite) {
        throw conflict();
      }
      counter += 1;
      const etag = `etag-${counter}`;
      store.set(pathname, { body: String(body), etag });
      return { pathname, url: `https://blob.test/${pathname}`, etag };
    },
    async del(pathname: string) {
      store.delete(pathname);
    },
    async list(options: any = {}) {
      const prefix = options.prefix || '';
      const blobs = Array.from(store.keys())
        .filter((k) => k.startsWith(prefix))
        .map((pathname) => ({ pathname }));
      return { blobs, hasMore: false };
    },
    __store: store,
  };
  return api;
});

const blobMock: any = require('@vercel/blob');

describe('BlobCollection', () => {
  let col: BlobCollection;

  beforeEach(() => {
    // Each test uses its own collection name; clear the fake store if exposed.
    blobMock.__store?.clear();
    col = new BlobCollection('testdocs');
  });

  it('inserts, finds, sorts, pages, updates, upserts and deletes', async () => {
    const first = await col.insertOne({ name: 'Bea', score: 2, dataType: 'x' });
    expect(first.insertedId).toEqual(expect.any(String));
    await col.insertMany([
      { _id: 'b', name: 'Ada', score: 3, dataType: 'x' },
      { _id: 'c', name: 'Cy', score: 1, dataType: 'y' },
    ]);

    expect(await col.countDocuments({ dataType: 'x' })).toBe(2);
    expect(await col.count({ dataType: 'y' })).toBe(1);

    const sorted = await col.find({ dataType: 'x' }, { sort: { score: -1 } }).toArray();
    expect(sorted.map((d: any) => d.name)).toEqual(['Ada', 'Bea']);

    const limited = await col.find({}, { sort: { score: 1 }, limit: 2 }).toArray();
    expect(limited.map((d: any) => d.name)).toEqual(['Cy', 'Bea']);

    const one = await col.findOne({ name: 'Ada' });
    expect(one).toMatchObject({ _id: 'b', score: 3 });

    // Legacy pattern: await collection.find(...) then call cursor.toArray().
    const cursor: any = await col.find({ dataType: 'x' });
    expect(cursor instanceof BlobCursor).toBe(false);
    const docs = await cursor.toArray();
    expect(docs).toHaveLength(2);

    const updated = await col.updateOne({ _id: 'b' }, { $inc: { score: 2 }, $set: { seen: true } });
    expect(updated).toMatchObject({ matchedCount: 1, modifiedCount: 1 });
    expect(await col.findOne({ _id: 'b' })).toMatchObject({ score: 5, seen: true });

    const upsert = await col.updateOne(
      { _id: 'z' },
      { $set: { name: 'Zed', score: 4 } },
      { upsert: true }
    );
    expect(upsert.upsertedId).toBe('z');
    expect(await col.findOne({ _id: 'z' })).toMatchObject({ name: 'Zed', score: 4 });

    await col.updateMany({ dataType: 'x' }, { $set: { tag: 'user' } });
    const tagged = await col.find({ tag: 'user' }).toArray();
    expect(tagged).toHaveLength(2);

    await col.replaceOne({ _id: 'c' }, { name: 'Cy2', dataType: 'y' });
    expect(await col.findOne({ _id: 'c' })).toMatchObject({ name: 'Cy2' });

    await col.deleteOne({ _id: 'z' });
    expect(await col.findOne({ _id: 'z' })).toBeNull();

    const removed = await col.deleteMany({ dataType: 'x' });
    expect(removed.deletedCount).toBe(2);
    expect(await col.countDocuments({})).toBe(1);
  });

  it('keeps concurrent inserts from different callers', async () => {
    await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        new BlobCollection('concurrent').insertOne({ _id: `u${i}`, n: i })
      )
    );
    const rows = await new BlobCollection('concurrent').find({}).toArray();
    expect(rows.map((r: any) => r._id).sort()).toEqual(
      Array.from({ length: 8 }, (_, i) => `u${i}`).sort()
    );
  });

  it('supports bulkWrite and database-level collection management', async () => {
    const res = await col.bulkWrite([
      { insertOne: { document: { _id: 'a', name: 'A' } } },
      { insertOne: { document: { _id: 'b', name: 'B' } } },
      { updateOne: { filter: { _id: 'a' }, update: { $set: { name: 'A2' } } } },
      { deleteOne: { filter: { _id: 'b' } } },
    ]);
    expect(res).toMatchObject({ acknowledged: true, insertedCount: 2, modifiedCount: 2, deletedCount: 1 });
    expect(await col.findOne({ _id: 'a' })).toMatchObject({ name: 'A2' });
    expect(await col.findOne({ _id: 'b' })).toBeNull();

    const db = new BlobDB();
    const created = await db.createCollection('library');
    await created.insertOne({ _id: 'x', title: 'Ladder' });
    const names = (await db.listCollections()).map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(['testdocs', 'library']));
    await db.dropCollection('library');
    expect((await db.listCollections()).map((c) => c.name)).not.toContain('library');
  });
});
