import { openai } from '../lib/openai-client';
// Initialize OpenAI client
const apiKey = process.env.OPENAI_API_KEY || '';
// Enhanced embedding cache with LRU-like behavior
// This will store more embeddings (250 instead of 100) and track insertion order
class LRUCache<K, V> {
  private readonly capacity: number;
  private readonly cache: Map<K, V>;
  
  constructor(capacity: number) {
    this.capacity = capacity;
    this.cache = new Map<K, V>();
  }
  
  get(key: K): V | undefined {
    if (!this.cache.has(key)) return undefined;
    
    // Delete and re-add to update access order
    const value = this.cache.get(key)!;
    this.cache.delete(key);
    this.cache.set(key, value);
    
    return value;
  }
  
  set(key: K, value: V): void {
    // Delete oldest entry if at capacity
    if (this.cache.size >= this.capacity) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) {
        this.cache.delete(firstKey);
      }
    }
    
    this.cache.set(key, value);
  }
  
  has(key: K): boolean {
    return this.cache.has(key);
  }
  
  size(): number {
    return this.cache.size;
  }
  
  clear(): void {
    this.cache.clear();
  }
}

// Create an LRU cache with capacity for 250 embeddings
const embeddingCache = new LRUCache<string, number[]>(250);

/**
 * Generate an embedding for the given text with enhanced caching
 * @param text The text to generate an embedding for
 * @returns The embedding array
 */
export async function getEmbedding(text: string): Promise<number[] | null> {
  try {
    // Create a consistent cache key - normalize whitespace and trim
    const cacheKey = text.trim().replace(/\s+/g, ' ').toLowerCase();
    
    // Check cache first to improve performance
    if (embeddingCache.has(cacheKey)) {
      return embeddingCache.get(cacheKey) ?? null;
    }
    
    // Use OpenAI embeddings for semantic search
    const response = await openai.embeddings.create({
      model: process.env.LOOB_EMBEDDING_MODEL || "BAAI/bge-m3", 
      input: cacheKey,
    });
    
    const embedding = response.data[0].embedding;
    
    // Cache the embedding for future use
    embeddingCache.set(cacheKey, embedding);
    
    return embedding;
  } catch (error) {
    console.error('Error generating embedding:', error);
    return null;
  }
} 