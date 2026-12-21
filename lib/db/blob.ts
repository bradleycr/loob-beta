// lib/db/blob.ts
// Vercel Blob-backed document store for production.
//
// The local file store (lib/db/local.ts) and Supabase are not usable on Vercel:
// the deployment filesystem is read-only and the old Supabase project no longer
// resolves. This store keeps one JSON document collection per blob in a private
// Vercel Blob store (BLOB_READ_WRITE_TOKEN) and exposes the same collection API
// as LocalCollection, using ETag conditional writes to avoid lost updates.

import crypto from 'node:crypto';
import {
  BlobPreconditionFailedError,
  del,
  get,
  list,
  put,
} from '@vercel/blob';
import {
  applyProjection,
  applyUpdate,
  clone,
  matches,
  normalizeForStorage,
  sortDocs,
  type Doc,
  type FindOptions,
  type WriteResult,
} from './local';

const PREFIX = 'loob-db/';
const COLLECTION_NAME_RE = /^[A-Za-z0-9_$-]+$/;
const MAX_WRITE_ATTEMPTS = 6;

function collectionPath(name: string): string {
  if (!COLLECTION_NAME_RE.test(name)) {
    throw new Error(`Invalid collection name: ${name}`);
  }
  return `${PREFIX}${name}.json`;
}

// Vercel Blob's GET can return a weak validator (W/"…") while conditional writes
// (x-if-match) compare against the strong ETag. Strip the weak prefix so an
// existing collection can actually be updated instead of 412-ing forever.
function toStrongEtag(etag: string | null | undefined): string | null {
  if (!etag) return null;
  return etag.startsWith('W/') ? etag.slice(2) : etag;
}

function isPreconditionError(err: any): boolean {
  return (
    err instanceof BlobPreconditionFailedError ||
    err?.name === 'BlobPreconditionFailedError' ||
    err?.statusCode === 412 ||
    /precondition|already exists/i.test(String(err?.message || ''))
  );
}

function isNotFoundError(err: any): boolean {
  return (
    err?.name === 'BlobNotFoundError' ||
    err?.statusCode === 404 ||
    /not found/i.test(String(err?.message || ''))
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Snapshot {
  docs: Doc[];
  etag: string | null;
  exists: boolean;
}

async function readSnapshot(name: string): Promise<Snapshot> {
  let res;
  try {
    res = await get(collectionPath(name), { access: 'private', useCache: false });
  } catch (err: any) {
    if (isNotFoundError(err)) return { docs: [], etag: null, exists: false };
    throw err;
  }
  if (!res) return { docs: [], etag: null, exists: false };
  if (res.statusCode !== 200 || !res.stream) {
    return { docs: [], etag: toStrongEtag(res.blob?.etag), exists: true };
  }
  const text = await new Response(res.stream).text();
  let parsed: any = null;
  try {
    parsed = JSON.parse(text || '[]');
  } catch (err) {
    console.error(`[blob-db] failed to parse collection "${name}"`);
  }
  const docs: Doc[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.docs)
      ? parsed.docs
      : [];
  return { docs, etag: toStrongEtag(res.blob?.etag), exists: true };
}

async function writeSnapshot(
  name: string,
  docs: Doc[],
  etag: string | null,
  exists: boolean
): Promise<void> {
  const body = JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), docs });
  const options: any = {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: false,
  };
  if (etag) options.ifMatch = etag;
  else if (exists) options.allowOverwrite = true;
  else options.allowOverwrite = false;
  await put(collectionPath(name), body, options);
}

// Per-process write serialization (in addition to cross-instance ETag checks).
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(name) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(
    name,
    next.then(
      () => undefined,
      () => undefined
    )
  );
  return next as Promise<T>;
}

async function modify<T>(
  name: string,
  mutate: (docs: Doc[]) => { result: T; docs?: Doc[] }
): Promise<T> {
  return withLock(name, async () => {
    for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
      const snap = await readSnapshot(name);
      const out = mutate(snap.docs.map(clone));
      if (!out.docs) return out.result;
      try {
        await writeSnapshot(name, out.docs, snap.etag, snap.exists);
        return out.result;
      } catch (err) {
        if (isPreconditionError(err) && attempt < MAX_WRITE_ATTEMPTS - 1) {
          await sleep(40 * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
    throw new Error(`[blob-db] could not write collection "${name}" after retries`);
  });
}

// --- cursor ---------------------------------------------------------------

/**
 * Lazy cursor over a blob-backed collection. It can be used exactly like
 * LocalCursor (`collection.find(...).sort(...).toArray()`), and is also
 * thenable so legacy code that does `const cursor = await collection.find()`
 * keeps working.
 */
export class BlobCursor {
  private offset = 0;

  constructor(
    private readonly name: string,
    private readonly filter: any = {},
    private opts: FindOptions = {}
  ) {}

  sort(spec: Record<string, any>): this {
    this.opts = { ...this.opts, sort: spec };
    return this;
  }

  limit(n: number): this {
    this.opts = { ...this.opts, limit: n };
    return this;
  }

  skip(n: number): this {
    this.opts = { ...this.opts, skip: n };
    return this;
  }

  project(spec: Record<string, 0 | 1 | boolean>): this {
    this.opts = { ...this.opts, projection: spec };
    return this;
  }

  private async resolve(): Promise<Doc[]> {
    const snap = await readSnapshot(this.name);
    const { sort, skip, limit, projection } = this.opts;
    let docs = snap.docs.filter((doc) => matches(doc, this.filter));
    docs = sortDocs(docs.map(clone), sort, Boolean((this.opts as any).includeSimilarity));
    if (skip) docs = docs.slice(skip);
    if (typeof limit === 'number' && limit >= 0) docs = docs.slice(0, limit);
    return docs.map((doc) => applyProjection(doc, projection));
  }

  async toArray(): Promise<Doc[]> {
    return this.resolve();
  }

  async next(): Promise<Doc | null> {
    const rows = await this.resolve();
    if (this.offset >= rows.length) return null;
    return rows[this.offset++];
  }

  async hasNext(): Promise<boolean> {
    return this.offset < (await this.resolve()).length;
  }

  async forEach(fn: (doc: Doc) => void): Promise<void> {
    for (const doc of await this.resolve()) fn(doc);
  }

  async map<T>(fn: (doc: Doc) => T): Promise<T[]> {
    return (await this.resolve()).map(fn);
  }

  async count(): Promise<number> {
    return (await this.resolve()).length;
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<Doc> {
    for (const doc of await this.resolve()) yield doc;
  }

  /**
   * Resolves to a non-thenable cursor view. This supports legacy call sites that
   * do `const cursor = await collection.find(...); await cursor.toArray();`.
   */
  then<TResult1 = any, TResult2 = never>(
    onFulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    onRejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    const view = {
      sort: (s: Record<string, any>) => this.sort(s),
      limit: (n: number) => this.limit(n),
      skip: (n: number) => this.skip(n),
      project: (p: Record<string, 0 | 1 | boolean>) => this.project(p),
      toArray: () => this.toArray(),
      next: () => this.next(),
      hasNext: () => this.hasNext(),
      forEach: (fn: (doc: Doc) => void) => this.forEach(fn),
      map: (fn: (doc: Doc) => any) => this.map(fn),
      count: () => this.count(),
    };
    return Promise.resolve(view).then(onFulfilled, onRejected);
  }
}

// --- collection -----------------------------------------------------------

export class BlobCollection {
  readonly name: string;

  constructor(name: string) {
    collectionPath(name); // validate early
    this.name = name;
  }

  find(filter: any = {}, options: FindOptions = {}): BlobCursor {
    return new BlobCursor(this.name, filter, { ...options });
  }

  async findOne(filter: any = {}, options: FindOptions = {}): Promise<Doc | null> {
    const docs = await this.find(filter, { ...options, limit: 1 }).toArray();
    return docs.length > 0 ? docs[0] : null;
  }

  async count(filter: any = {}): Promise<number> {
    return this.countDocuments(filter);
  }

  async countDocuments(filter: any = {}): Promise<number> {
    const snap = await readSnapshot(this.name);
    return snap.docs.filter((doc) => matches(doc, filter)).length;
  }

  async insertOne(doc: Doc): Promise<WriteResult> {
    return modify(this.name, (docs) => {
      const toInsert = { ...normalizeForStorage(doc) };
      if (!toInsert._id) toInsert._id = crypto.randomUUID();
      if (docs.some((existing) => existing._id === toInsert._id)) {
        throw new Error(`Duplicate _id: ${toInsert._id}`);
      }
      docs.push(toInsert);
      return {
        docs,
        result: {
          acknowledged: true,
          insertedId: toInsert._id,
          insertedCount: 1,
          matchedCount: 0,
          modifiedCount: 0,
        },
      };
    });
  }

  async insertMany(docsToInsert: Doc[]): Promise<WriteResult & { insertedIds: string[] }> {
    return modify(this.name, (docs) => {
      const insertedIds: string[] = [];
      for (const doc of docsToInsert) {
        const toInsert = { ...normalizeForStorage(doc) };
        if (!toInsert._id) toInsert._id = crypto.randomUUID();
        if (docs.some((existing) => existing._id === toInsert._id)) {
          throw new Error(`Duplicate _id: ${toInsert._id}`);
        }
        docs.push(toInsert);
        insertedIds.push(toInsert._id);
      }
      return {
        docs,
        result: {
          acknowledged: true,
          insertedCount: insertedIds.length,
          insertedIds,
          matchedCount: 0,
          modifiedCount: 0,
        },
      };
    });
  }

  async updateOne(
    filter: any,
    update: Doc,
    options: { upsert?: boolean } = {}
  ): Promise<WriteResult> {
    return modify<WriteResult>(this.name, (docs) => {
      const index = docs.findIndex((doc) => matches(doc, filter));
      if (index === -1) {
        if (options.upsert) {
          const base = normalizeForStorage(update.$set ?? update);
          const toInsert = { ...filter, ...base };
          if (!toInsert._id) toInsert._id = crypto.randomUUID();
          docs.push(toInsert);
          return {
            docs,
            result: {
              acknowledged: true,
              matchedCount: 0,
              modifiedCount: 0,
              upsertedId: toInsert._id,
            },
          };
        }
        return { result: { acknowledged: true, matchedCount: 0, modifiedCount: 0 } };
      }
      docs[index] = normalizeForStorage(applyUpdate(docs[index], update));
      return { docs, result: { acknowledged: true, matchedCount: 1, modifiedCount: 1 } };
    });
  }

  async updateMany(filter: any, update: Doc): Promise<WriteResult> {
    return modify(this.name, (docs) => {
      let matchedCount = 0;
      let modifiedCount = 0;
      for (let i = 0; i < docs.length; i++) {
        if (!matches(docs[i], filter)) continue;
        matchedCount++;
        docs[i] = normalizeForStorage(applyUpdate(docs[i], update));
        modifiedCount++;
      }
      return {
        docs: matchedCount > 0 ? docs : undefined,
        result: { acknowledged: true, matchedCount, modifiedCount },
      };
    });
  }

  async replaceOne(
    filter: any,
    replacement: Doc,
    options: { upsert?: boolean } = {}
  ): Promise<WriteResult> {
    return modify<WriteResult>(this.name, (docs) => {
      const index = docs.findIndex((doc) => matches(doc, filter));
      if (index === -1) {
        if (options.upsert) {
          const toInsert = { ...normalizeForStorage(replacement) };
          if (!toInsert._id) toInsert._id = crypto.randomUUID();
          docs.push(toInsert);
          return {
            docs,
            result: {
              acknowledged: true,
              matchedCount: 0,
              modifiedCount: 0,
              upsertedId: toInsert._id,
            },
          };
        }
        return { result: { acknowledged: true, matchedCount: 0, modifiedCount: 0 } };
      }
      docs[index] = {
        ...normalizeForStorage(replacement),
        _id: replacement._id ?? docs[index]._id,
      };
      return { docs, result: { acknowledged: true, matchedCount: 1, modifiedCount: 1 } };
    });
  }

  async deleteOne(filter: any = {}): Promise<WriteResult> {
    return modify(this.name, (docs) => {
      const index = docs.findIndex((doc) => matches(doc, filter));
      if (index === -1) {
        return {
          result: { acknowledged: true, matchedCount: 0, modifiedCount: 0, deletedCount: 0 },
        };
      }
      docs.splice(index, 1);
      return {
        docs,
        result: { acknowledged: true, matchedCount: 1, modifiedCount: 1, deletedCount: 1 },
      };
    });
  }

  async deleteMany(filter: any = {}): Promise<WriteResult> {
    return modify(this.name, (docs) => {
      const remaining = docs.filter((doc) => !matches(doc, filter));
      const deletedCount = docs.length - remaining.length;
      return {
        docs: deletedCount > 0 ? remaining : undefined,
        result: {
          acknowledged: true,
          matchedCount: deletedCount,
          modifiedCount: deletedCount,
          deletedCount,
        },
      };
    });
  }

  async bulkWrite(operations: any[]): Promise<WriteResult> {
    return modify(this.name, (docs) => {
      const result: WriteResult = {
        acknowledged: true,
        matchedCount: 0,
        modifiedCount: 0,
        deletedCount: 0,
        insertedCount: 0,
      };
      for (const op of operations) {
        if (op.insertOne) {
          const toInsert = { ...normalizeForStorage(op.insertOne.document) };
          if (!toInsert._id) toInsert._id = crypto.randomUUID();
          if (docs.some((existing) => existing._id === toInsert._id)) {
            throw new Error(`Duplicate _id: ${toInsert._id}`);
          }
          docs.push(toInsert);
          result.insertedCount = (result.insertedCount ?? 0) + 1;
          result.insertedId = toInsert._id;
        } else if (op.updateOne) {
          const { filter, update, upsert } = op.updateOne;
          const index = docs.findIndex((doc) => matches(doc, filter));
          if (index === -1) {
            if (upsert) {
              const base = normalizeForStorage(update.$set ?? update);
              const toInsert = { ...filter, ...base };
              if (!toInsert._id) toInsert._id = crypto.randomUUID();
              docs.push(toInsert);
              result.upsertedId = toInsert._id;
            }
          } else {
            docs[index] = normalizeForStorage(applyUpdate(docs[index], update));
            result.matchedCount += 1;
            result.modifiedCount += 1;
          }
        } else if (op.updateMany) {
          const { filter, update } = op.updateMany;
          for (let i = 0; i < docs.length; i++) {
            if (!matches(docs[i], filter)) continue;
            docs[i] = normalizeForStorage(applyUpdate(docs[i], update));
            result.matchedCount += 1;
            result.modifiedCount += 1;
          }
        } else if (op.deleteOne) {
          const index = docs.findIndex((doc) => matches(doc, op.deleteOne.filter));
          if (index !== -1) {
            docs.splice(index, 1);
            result.deletedCount = (result.deletedCount ?? 0) + 1;
            result.matchedCount += 1;
            result.modifiedCount += 1;
          }
        } else if (op.deleteMany) {
          const remaining = docs.filter((doc) => !matches(doc, op.deleteMany.filter));
          const deleted = docs.length - remaining.length;
          docs.splice(0, docs.length, ...remaining);
          result.deletedCount = (result.deletedCount ?? 0) + deleted;
          result.matchedCount += deleted;
          result.modifiedCount += deleted;
        } else if (op.replaceOne) {
          const { filter, replacement, update, upsert } = op.replaceOne;
          const index = docs.findIndex((doc) => matches(doc, filter));
          if (index === -1) {
            if (upsert) {
              const toInsert = { ...normalizeForStorage(replacement ?? update) };
              if (!toInsert._id) toInsert._id = crypto.randomUUID();
              docs.push(toInsert);
              result.upsertedId = toInsert._id;
            }
          } else {
            docs[index] = {
              ...normalizeForStorage(replacement ?? update),
              _id: replacement?._id ?? docs[index]._id,
            };
            result.matchedCount += 1;
            result.modifiedCount += 1;
          }
        } else {
          throw new Error(`[blob-db] unsupported bulkWrite operation: ${Object.keys(op).join(', ')}`);
        }
      }
      return { docs, result };
    });
  }
}

// --- database -------------------------------------------------------------

export class BlobDB {
  async collection(name: string): Promise<BlobCollection> {
    return new BlobCollection(name);
  }

  async createCollection(name: string, _options?: any): Promise<BlobCollection> {
    collectionPath(name);
    const snap = await readSnapshot(name);
    if (!snap.exists) {
      try {
        await writeSnapshot(name, [], null, false);
      } catch (err) {
        if (!isPreconditionError(err)) throw err;
      }
    }
    return new BlobCollection(name);
  }

  async listCollections(): Promise<{ name: string }[]> {
    const out: { name: string }[] = [];
    let cursor: string | undefined;
    do {
      const page: any = await list({ prefix: PREFIX, limit: 1000, cursor });
      for (const blob of page.blobs || []) {
        if (!blob.pathname.startsWith(PREFIX) || !blob.pathname.endsWith('.json')) continue;
        out.push({ name: blob.pathname.slice(PREFIX.length, -'.json'.length) });
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return out;
  }

  async dropCollection(name: string): Promise<void> {
    try {
      await del(collectionPath(name));
    } catch (err) {
      if (!isNotFoundError(err)) throw err;
    }
  }
}
