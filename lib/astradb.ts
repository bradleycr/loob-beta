// lib/astradb.ts
// Backwards-compatible wrapper around the app's database client (lib/db).
// Older code imports { astraDb, getCollection, getAstraDbInstance, connectAstraDb }
// from here; all of it now routes through lib/db so the storage backend can be
// switched in one place.

import { getDb, getCollection as dbGetCollection, connectDb, type DbClient } from './db';

export async function getAstraDbInstance(): Promise<DbClient> {
  return getDb();
}

export const astraDb = {
  async collection(collectionName: string) {
    return getDb().collection(collectionName);
  },
  async createCollection(collectionName: string, options: any) {
    return getDb().createCollection(collectionName, options);
  },
  async listCollections() {
    return getDb().listCollections();
  },
  async dropCollection(collectionName: string) {
    return getDb().dropCollection(collectionName);
  },
};

export async function getCollection(collectionName: string) {
  return dbGetCollection(collectionName);
}

export async function connectAstraDb() {
  return connectDb();
}
