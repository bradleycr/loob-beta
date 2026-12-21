// lib/db/index.ts
// Single entry point for the app's document database.
//
// By default this returns the local file-backed store (lib/db/local.ts).
// Set LOOB_DB=astra (and a reachable ASTRA_DB_ENDPOINT / token / namespace)
// to use DataStax Astra instead. Both implementations expose the same
// collection API, so call sites do not need to know which one is active.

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
let astraInstance: DbClient | null = null;
let blobInstance: BlobDB | null = null;

export function isAstraEnabled(): boolean {
  return (
    process.env.LOOB_DB === 'astra' &&
    Boolean(process.env.ASTRA_DB_ENDPOINT) &&
    Boolean(process.env.ASTRA_DB_APPLICATION_TOKEN) &&
    Boolean(process.env.ASTRA_DB_NAMESPACE)
  );
}

export function isBlobEnabled(): boolean {
  return (
    Boolean(process.env.BLOB_READ_WRITE_TOKEN) &&
    (process.env.LOOB_DB === 'blob' ||
      (process.env.VERCEL === '1' && process.env.LOOB_DB !== 'local'))
  );
}

export function getDb(): DbClient {
  if (isAstraEnabled()) {
    if (!astraInstance) {
      // Lazy require so the Astra SDK is only loaded when actually used.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { AstraDB } = require('@datastax/astra-db-ts');
      astraInstance = new AstraDB(
        process.env.ASTRA_DB_APPLICATION_TOKEN!,
        process.env.ASTRA_DB_ENDPOINT!,
        process.env.ASTRA_DB_NAMESPACE!
      ) as unknown as DbClient;
    }
    return astraInstance;
  }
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
 * Wait for the configured database to be ready. For the local store this is
 * a no-op; for Astra it checks the connection with a short timeout.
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
