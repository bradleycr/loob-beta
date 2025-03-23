// lib/astraDB.ts
import { AstraDB } from '@datastax/astra-db-ts';

// Use a lazy initialization pattern for the AstraDB client
let astraDbInstance: AstraDB | null = null;
let isInitializing = false;
let initPromise: Promise<AstraDB> | null = null;

/**
 * Get the AstraDB instance with lazy initialization
 * This ensures the client is only created when needed and properly initialized
 */
export async function getAstraDbInstance(): Promise<AstraDB> {
  // If we already have an instance, return it
  if (astraDbInstance) {
    return astraDbInstance;
  }

  // If initialization is in progress, wait for it
  if (initPromise) {
    return initPromise;
  }

  // Start initialization
  isInitializing = true;
  initPromise = new Promise((resolve, reject) => {
    try {
      // Validate env variables
      const token = process.env.ASTRA_DB_APPLICATION_TOKEN;
      const endpoint = process.env.ASTRA_DB_ENDPOINT;
      const namespace = process.env.ASTRA_DB_NAMESPACE;
      
      if (!token || !endpoint || !namespace) {
        throw new Error(`Missing AstraDB config: Token=${!!token}, Endpoint=${!!endpoint}, Namespace=${!!namespace}`);
      }
      
      // Create new instance
      astraDbInstance = new AstraDB(token, endpoint, namespace);
      resolve(astraDbInstance);
    } catch (err) {
      console.error('Failed to initialize AstraDB:', err);
      reject(err);
    } finally {
      isInitializing = false;
      initPromise = null;
    }
  });
  
  return initPromise;
}

// Backward compatibility - export the instance directly
// Use the getter function internally
export const astraDb = {
  async collection(collectionName: string) {
    const instance = await getAstraDbInstance();
    return instance.collection(collectionName);
  },
  async createCollection(collectionName: string, options: any) {
    const instance = await getAstraDbInstance();
    return instance.createCollection(collectionName, options);
  }
} as AstraDB;

/**
 * List all collections in the database
 * This is a workaround since the findCollections method doesn't exist in the current AstraDB client
 * @returns Array of collection objects
 */
export async function findCollections() {
  try {
    // Get the properly initialized instance
    const instance = await getAstraDbInstance();
    
    // @ts-ignore - Access internal client (this is a workaround)
    const rawClient = instance._client;
    
    if (!rawClient) {
      throw new Error('AstraDB client not fully initialized');
    }
    
    // Use the underlying MongoDB driver's listCollections method
    const collections = await rawClient.db().listCollections().toArray();
    return collections.map(c => ({ name: c.name, ...c }));
  } catch (error) {
    console.error('Error finding collections:', error);
    throw error;
  }
}

/**
 * Verify the AstraDB connection is working
 * @returns True if connection is working, error object if not
 */
export async function verifyAstraDbConnection() {
  try {
    // This is a lightweight connection check - it just validates that
    // a collection operation would work by getting a reference (no query executed)
    const instance = await getAstraDbInstance();
    const testCollection = instance.collection('test');
    
    if (!testCollection) {
      throw new Error('Failed to get test collection reference');
    }
    
    return true;
  } catch (error) {
    console.error('AstraDB connection error:', error);
    return error;
  }
}

/**
 * Get a collection with error handling - optimized version without extra testing
 * @param collectionName - Name of the collection to get
 * @returns The collection instance
 */
export async function getCollection(collectionName: string) {
  try {
    // Get the AstraDB instance and then the collection
    const instance = await getAstraDbInstance();
    return instance.collection(collectionName);
  } catch (error) {
    console.error(`Error getting collection ${collectionName}:`, error);
    throw new Error(`Failed to get collection ${collectionName}`);
  }
}

/**
 * Initialize a collection with vector search capabilities
 * @param collectionName - Name of the collection
 * @param dimension - Vector dimension (default: 1536 for OpenAI embeddings)
 * @param metric - Similarity metric to use (default: cosine)
 */
export async function initializeCollection(
  collectionName: string,
  dimension: number = 1536,
  metric: 'cosine' | 'euclidean' | 'dot_product' = 'cosine'
) {
  try {
    const instance = await getAstraDbInstance();
    await instance.createCollection(collectionName, {
      vector: {
        dimension,
        metric,
      },
    });
    console.log(`Collection "${collectionName}" created successfully`);
  } catch (error) {
    // If collection already exists, this is fine
    if (error instanceof Error && error.message.includes('already exists')) {
      console.log(`Collection "${collectionName}" already exists`);
      return;
    }
    console.error(`Error creating collection ${collectionName}:`, error);
    throw error;
  }
}
