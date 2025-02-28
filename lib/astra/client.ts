// lib/astra/client.ts
import { AstraDB } from '@datastax/astra-db-ts';

// Initialize AstraDB connection
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

/**
 * Get the AstraDB client instance
 * @returns The AstraDB client
 */
export function getAstraClient() {
  return astraDb;
}

/**
 * Get a collection with error handling
 * @param collectionName - Name of the collection to get
 * @returns The collection instance
 */
export async function getCollection(collectionName: string) {
  try {
    return await astraDb.collection(collectionName);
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
    await astraDb.createCollection(collectionName, {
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