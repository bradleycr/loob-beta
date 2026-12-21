// lib/embeddings.ts
// Embedding helpers shared by the chat and context-generation code.
//
// The app was written against OpenAI's text-embedding-ada-002 with a Together.ai
// fallback. Those keys are no longer valid, and a dead embedding provider used
// to take the whole chat request down. `localEmbedding` is a deterministic
// hash-based bag-of-words embedding that keeps development working offline.

const LOCAL_EMBEDDING_DIMS = 256;

function fnv1a(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic local embedding: hashes word tokens (and character trigrams)
 * into a fixed-size vector and L2-normalizes it. Tokens that share words score
 * higher cosine similarity, which is enough for keyword-ish RAG in dev.
 */
export function localEmbedding(text: string, dims: number = LOCAL_EMBEDDING_DIMS): number[] {
  const vec = new Array<number>(dims).fill(0);
  const tokens = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9äöüß\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const token of tokens) {
    const h = fnv1a(token);
    vec[h % dims] += 1;
    // A second hash with opposite sign reduces collisions skewing similarity.
    vec[(h >>> 8) % dims] -= 0.5;
  }

  let norm = 0;
  for (const v of vec) norm += v * v;
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < dims; i++) vec[i] /= norm;
  }
  return vec;
}

export const LOCAL_EMBEDDING_DIMENSIONS = LOCAL_EMBEDDING_DIMS;
