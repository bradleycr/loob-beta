// lib/astraDB.ts
import { AstraDB } from '@datastax/astra-db-ts';

// Validate required environment variables
const requiredEnvVars = {
  ASTRA_DB_APPLICATION_TOKEN: process.env.ASTRA_DB_APPLICATION_TOKEN,
  ASTRA_DB_ENDPOINT: process.env.ASTRA_DB_ENDPOINT,
  ASTRA_DB_NAMESPACE: process.env.ASTRA_DB_NAMESPACE,
};

// Check for missing environment variables
const missingVars = Object.entries(requiredEnvVars)
  .filter(([key, value]) => !value)
  .map(([key]) => key);

if (missingVars.length > 0) {
  throw new Error(
    `Missing required environment variables: ${missingVars.join(", ")}`
  );
}

// Initialize AstraDB client
export const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

// Export collections for convenience
export const collections = {
  library: () => astraDb.collection('library'),
  messages: () => astraDb.collection('messages'),
  usersandloobricates: () => astraDb.collection('usersandloobricates'),
};

export default astraDb;

/**
 * Initializes a collection with vector capabilities.
 * @param {string} collectionName - Name of the collection.
 * @param {string} similarityMetric - Similarity metric (e.g., 'cosine').
 */
export const initializeCollection = async (
  collectionName: string,
  similarityMetric: 'cosine' | 'euclidean' | 'dot_product' = 'cosine'
) => {
  try {
    const res = await astraDb.createCollection(collectionName, {
      vector: {
        dimension: 1536, // Ensure this matches your embedding model's dimension
        metric: similarityMetric,
      },
    });
    console.log(`Collection "${collectionName}" created:`, res);
  } catch (e) {
    console.log(`Collection "${collectionName}" already exists.`);
  }
};

/**
 * Retrieves a collection.
 * @param {string} collectionName - Name of the collection.
 * @returns {Collection} - AstraDB Collection Instance
 */
export const getCollection = async (collectionName: string) => {
  return await astraDb.collection(collectionName);
};

export async function getAstraClient() {
  // ... existing client initialization code
  return client;
}
