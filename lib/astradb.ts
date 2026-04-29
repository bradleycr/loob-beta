import { AstraDB } from '@datastax/astra-db-ts';

let astraDbInstance: AstraDB | null = null;
let initPromise: Promise<AstraDB> | null = null;

export async function getAstraDbInstance(): Promise<AstraDB> {
  if (astraDbInstance) return astraDbInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const token = process.env.ASTRA_DB_APPLICATION_TOKEN;
    const endpoint = process.env.ASTRA_DB_ENDPOINT;
    const namespace = process.env.ASTRA_DB_NAMESPACE;

    if (!token || !endpoint || !namespace) {
      throw new Error(
        `Missing AstraDB config: Token=${!!token}, Endpoint=${!!endpoint}, Namespace=${!!namespace}`,
      );
    }

    astraDbInstance = new AstraDB(token, endpoint, namespace);
    return astraDbInstance;
  })();

  try {
    return await initPromise;
  } finally {
    initPromise = null;
  }
}

export const astraDb = {
  async collection(collectionName: string) {
    const instance = await getAstraDbInstance();
    return instance.collection(collectionName);
  },
  async createCollection(collectionName: string, options: any) {
    const instance = await getAstraDbInstance();
    return instance.createCollection(collectionName, options);
  },
};

export async function getCollection(collectionName: string) {
  const instance = await getAstraDbInstance();
  return instance.collection(collectionName);
}

export async function connectAstraDb() {
  const db = await getAstraDbInstance();
  const usersCollection = await db.collection('usersandloobricates');
  const messagesCollection = await db.collection('messages');
  const memoriesCollection = await db.collection('memories');

  return {
    db,
    usersCollection,
    messagesCollection,
    memoriesCollection,
  };
}
