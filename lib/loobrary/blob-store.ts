// Loobrary Graph — production persistence via a single SQLite snapshot blob.
//
// Vercel's deployment filesystem is read-only, and node:sqlite can only write
// into /tmp. On each Loobrary request (and each graph mirror from the Add flow)
// we hydrate the SQLite file from a private Vercel Blob, run the synchronous
// graph engine against /tmp, and write the changed snapshot back using the
// blob's ETag as an optimistic lock. Local development keeps using data/loobrary-graph.sqlite.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { getDb, resetDb } from './db';

const GRAPH_BLOB_PATHNAME = 'loob-graph/loobrary-graph.sqlite';
const MAX_ATTEMPTS = 3;

interface GraphTicket {
  etag: string | null;
  bytes: Buffer | null;
  existed: boolean;
}

function isNotFound(err: any): boolean {
  return (
    err?.name === 'BlobNotFoundError' ||
    err?.statusCode === 404 ||
    /not found/i.test(String(err?.message || ''))
  );
}

function isPrecondition(err: any): boolean {
  return (
    err instanceof BlobPreconditionFailedError ||
    err?.name === 'BlobPreconditionFailedError' ||
    err?.statusCode === 412 ||
    /precondition|already exists/i.test(String(err?.message || ''))
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function isBlobGraphEnabled(): boolean {
  return (
    Boolean(process.env.BLOB_READ_WRITE_TOKEN) &&
    (process.env.LOOBRARY_BLOB_SYNC === '1' ||
      (process.env.VERCEL === '1' && process.env.LOOBRARY_BLOB_SYNC !== '0'))
  );
}

function localGraphPath(): string {
  return process.env.LOOBRARY_GRAPH_LOCAL_PATH || '/tmp/loobrary-graph.sqlite';
}

function removeLocalDbFiles(): void {
  const local = localGraphPath();
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.rmSync(local + suffix, { force: true });
    } catch {
      /* ignore */
    }
  }
}

async function hydrateGraph(): Promise<GraphTicket> {
  process.env.LOOBRARY_DB_PATH = localGraphPath();
  // Close any connection this Lambda instance still holds before swapping files.
  resetDb();
  removeLocalDbFiles();

  let result: Awaited<ReturnType<typeof get>> = null;
  try {
    result = await get(GRAPH_BLOB_PATHNAME, { access: 'private', useCache: false });
  } catch (err) {
    if (!isNotFound(err)) throw err;
  }

  if (result && result.statusCode === 200 && result.stream) {
    const bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
    fs.mkdirSync(path.dirname(localGraphPath()), { recursive: true });
    fs.writeFileSync(localGraphPath(), bytes);
    return { etag: result.blob?.etag || null, bytes, existed: true };
  }

  // First run on an empty store: seed from the graph bundled with the deployment
  // (if present). Otherwise the engine starts a fresh empty graph.
  const seedPath = path.join(process.cwd(), 'data', 'loobrary-graph.sqlite');
  let seed: Buffer | null = null;
  try {
    if (fs.existsSync(seedPath)) seed = fs.readFileSync(seedPath);
  } catch (err: any) {
    console.warn('[loobrary] could not read bundled graph seed:', err?.message || err);
  }
  if (seed) {
    fs.mkdirSync(path.dirname(localGraphPath()), { recursive: true });
    fs.writeFileSync(localGraphPath(), seed);
  }
  return { etag: null, bytes: seed, existed: false };
}

async function persistGraph(ticket: GraphTicket): Promise<void> {
  const local = localGraphPath();
  if (!fs.existsSync(local)) return;

  // Flush WAL, close the connection so the main file is a complete snapshot.
  try {
    const db = getDb();
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch (err: any) {
    console.warn('[loobrary] checkpoint before snapshot failed:', err?.message || err);
  }
  resetDb();

  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(local);
  } catch {
    return;
  }
  if (ticket.bytes && bytes.equals(ticket.bytes)) return;

  // Sanity: never overwrite a good snapshot with an empty file.
  if (bytes.length === 0) throw new Error('Refusing to persist an empty graph snapshot');

  const options: any = {
    access: 'private',
    contentType: 'application/x-sqlite3',
    addRandomSuffix: false,
  };
  if (ticket.etag) options.ifMatch = ticket.etag;
  else if (ticket.existed) options.allowOverwrite = true;
  else options.allowOverwrite = false;

  await put(GRAPH_BLOB_PATHNAME, bytes, options);
}

// Serialize graph work per Lambda instance so two concurrent requests cannot
// hydrate/swap the same /tmp file underneath each other.
let queue: Promise<unknown> = Promise.resolve();

export async function runWithBlobGraph<T>(fn: () => Promise<T> | T): Promise<T> {
  if (!isBlobGraphEnabled()) return fn();

  const run = async (): Promise<T> => {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const ticket = await hydrateGraph();
      const result = await fn();
      try {
        await persistGraph(ticket);
        return result;
      } catch (err) {
        if (isPrecondition(err) && attempt < MAX_ATTEMPTS - 1) {
          await sleep(80 * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
    throw new Error('[loobrary] could not persist graph snapshot after retries');
  };

  const task = queue.then(run, run);
  queue = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

/** Exposed for tests/diagnostics: the path used when blob sync is enabled. */
export function graphLocalPathForTests(): string {
  return localGraphPath();
}
