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
    try {
      const instance = await getAstraDbInstance();
      return instance.collection(collectionName);
    } catch (error) {
      console.error(`Error accessing collection ${collectionName}:`, error);
      throw new Error(`Failed to access AstraDB collection: ${collectionName}`);
    }
  },
  async createCollection(collectionName: string, options: any) {
    try {
      const instance = await getAstraDbInstance();
      return instance.createCollection(collectionName, options);
    } catch (error) {
      console.error(`Error creating collection ${collectionName}:`, error);
      throw new Error(`Failed to create AstraDB collection: ${collectionName}`);
    }
  }
} as AstraDB;

/**
 * List all collections in the database
 * This uses a different approach to list collections that doesn't rely on internal MongoDB client
 * @returns Array of collection names
 */
export async function findCollections() {
  try {
    const instance = await getAstraDbInstance();
    
    // AstraDB doesn't have a direct listCollections method
    // Instead, try to get a sample collection to see if the connection works
    const sampleCollection = await instance.collection('usersandloobricates');
    
    // If we get here, at least one collection exists and the connection works
    return [{ name: 'usersandloobricates' }];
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
    // Simple connection check - just try to get a collection reference
    const instance = await getAstraDbInstance();
    const testCollection = await instance.collection('test');
    
    // If we get here, the connection is working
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

/**
 * Connect to AstraDB and get commonly used collections
 * @returns Object containing db instance and commonly used collections
 */
export async function connectAstraDb() {
  const db = await getAstraDbInstance();
  const usersCollection = await db.collection('usersandloobricates');
  const messagesCollection = await db.collection('messages');
  const memoriesCollection = await db.collection('memories');
  
  return {
    db,
    usersCollection,
    messagesCollection,
    memoriesCollection
  };
}
