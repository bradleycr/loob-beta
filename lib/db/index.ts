// lib/db/index.ts
// Single entry point for the app's document database.
//
// By default this returns the local file-backed store (lib/db/local.ts).
// On Vercel with BLOB_READ_WRITE_TOKEN set (or LOOB_DB=blob) it returns the
// private Blob-backed store (lib/db/blob.ts). Both expose the same collection
// API, so call sites do not need to know which one is active.

import { LocalDB } from './local';
import { BlobDB } from './blob';

export type { Doc } from './local';
export { LocalCollection, LocalDB, LocalCursor } from './local';
export { BlobCollection, BlobDB, BlobCursor } from './blob';

import type { LocalCollection } from './local';
import type { BlobCollection } from './blob';

export type DbClient = LocalDB | BlobDB;
/** Drop-in alias for the old `Collection` type from the Astra SDK. */
export type Collection = LocalCollection | BlobCollection;

let localInstance: LocalDB | null = null;
let blobInstance: BlobDB | null = null;

export function isBlobEnabled(): boolean {
  return (
    Boolean(process.env.BLOB_READ_WRITE_TOKEN) &&
    (process.env.LOOB_DB === 'blob' ||
      (process.env.VERCEL === '1' && process.env.LOOB_DB !== 'local'))
  );
}

export function getDb(): DbClient {
  if (isBlobEnabled()) {
    if (!blobInstance) blobInstance = new BlobDB();
    return blobInstance;
  }
  if (!localInstance) localInstance = new LocalDB();
  return localInstance;
}

/** Await a collection by name. */
export async function getCollection(collectionName: string) {
  return getDb().collection(collectionName);
}

/**
 * Wait for the configured database to be ready. For both stores this opens the
 * collections the app expects on first use.
 */
export async function connectDb() {
  const db = getDb();
  return {
    db,
    usersCollection: await db.collection('usersandloobricates'),
    messagesCollection: await db.collection('messages'),
    memoriesCollection: await db.collection('memories'),
  };
}
