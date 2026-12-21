// lib/openai-client.ts
// Shared OpenAI-compatible client. Created lazily so importing modules that only
// need types (or tests) does not require an API key at import time.
//
// Configuration (first match wins):
//   LLM_BASE_URL / OPENAI_BASE_URL  -> base URL of an OpenAI-compatible endpoint
//                                      (e.g. a self-hosted cluster)
//   LLM_API_KEY  / OPENAI_API_KEY   -> bearer token for that endpoint
//
// Keeping this in one place stops every route re-inventing its own client with a
// stale provider/key combination.

import OpenAI from 'openai';

let client: OpenAI | null = null;

export function getOpenAIConfig(): { apiKey: string; baseURL?: string } {
  const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '';
  const baseURL = process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL || undefined;
  if (!apiKey) {
    throw new Error('No LLM credentials configured (set LLM_API_KEY or OPENAI_API_KEY)');
  }
  return baseURL ? { apiKey, baseURL } : { apiKey };
}

export function getOpenAIClient(): OpenAI {
  if (!client) {
    client = new OpenAI(getOpenAIConfig());
  }
  return client;
}

/** Default chat model for this app (cluster model unless overridden). */
export function getChatModel(): string {
  return process.env.LOOB_CHAT_MODEL || 'deepseek-v4_1-flash';
}

/** Model used for embeddings (cluster serves BAAI/bge-m3 unless overridden). */
export function getEmbeddingModel(): string {
  return process.env.LOOB_EMBEDDING_MODEL || 'BAAI/bge-m3';
}

// Proxy keeps the familiar `openai.xxx.yyy()` call shape while deferring
// construction until first use.
export const openai: OpenAI = new Proxy({} as OpenAI, {
  get(_target, prop) {
    const instance = getOpenAIClient() as any;
    const value = instance[prop];
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});
