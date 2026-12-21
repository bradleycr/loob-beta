import { openai } from "@/lib/openai-client";

// Create an LRU cache for embeddings with a fixed size
class LRUCache<K, V> {
  private readonly capacity: number;
  private readonly cache = new Map<K, V>();
  private readonly keyOrder: K[] = [];

  constructor(capacity: number) {
    this.capacity = capacity;
  }

  get(key: K): V | undefined {
    if (!this.cache.has(key)) return undefined;
    
    // Move the accessed key to the end (most recently used)
    this.keyOrder.splice(this.keyOrder.indexOf(key), 1);
    this.keyOrder.push(key);
    
    return this.cache.get(key);
  }

  set(key: K, value: V): void {
    if (this.cache.has(key)) {
      // Update existing key
      this.cache.set(key, value);
      // Move to the end (most recently used)
      this.keyOrder.splice(this.keyOrder.indexOf(key), 1);
      this.keyOrder.push(key);
      return;
    }

    // Add new key
    if (this.keyOrder.length >= this.capacity) {
      // Remove least recently used
      const lruKey = this.keyOrder.shift()!;
      this.cache.delete(lruKey);
    }
    
    this.cache.set(key, value);
    this.keyOrder.push(key);
  }
  
  get size(): number {
    return this.cache.size;
  }
}

// Initialize embedding cache with 500 entry capacity
const embeddingCache = new LRUCache<string, number[]>(500);

/**
 * Generates embeddings for input text - optimized version with LRU caching
 * @param input The text to generate embeddings for
 * @returns The generated embedding vector
 */
export async function generateEmbeddingsWithFallback(input: string): Promise<number[]> {
  if (!input || input.trim().length === 0) {
    throw new Error('Cannot generate embeddings for empty input');
  }
  
  // Normalize the input to improve cache hit rate
  // - Convert to lowercase
  // - Normalize whitespace
  // - Trim
  const normalizedInput = input.toLowerCase().replace(/\s+/g, ' ').trim();
  
  // Check cache first
  const cachedEmbedding = embeddingCache.get(normalizedInput);
  if (cachedEmbedding) {
    return cachedEmbedding;
  }
  
  try {
    // Generate embedding with OpenAI
    const embeddingResponse = await openai.embeddings.create({
      model: process.env.LOOB_EMBEDDING_MODEL || "BAAI/bge-m3",
      input: normalizedInput,
    });
    
    const embedding = embeddingResponse.data[0].embedding;
    
    // Cache the result
    embeddingCache.set(normalizedInput, embedding);
    
    return embedding;
  } catch (error) {
    // Handle errors but don't fall back to another provider (this caused latency issues)
    console.error('Error generating embeddings:', error);
    throw new Error('Failed to generate embeddings. Please try again.');
  }
} 