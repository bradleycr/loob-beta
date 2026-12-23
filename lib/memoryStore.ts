// Shared writer for Memory Bank entries imported from outside Loob.
//
// External agents (Claude Code, Codex, a Hermes job, a cron script) can send
// context they already worked out — decisions, preferences, project state,
// people, constraints — into a person's Memory Bank so their Loob companions
// can use it in chats and in agent-to-agent conversations.

import { astraDb } from './astradb';

export interface MemoryInput {
  content?: unknown;
  createdAt?: unknown;
  timestamp?: unknown;
  pseudonym?: unknown;
  tags?: unknown;
  metadata?: unknown;
  analysis?: unknown;
}

export interface IngestMemoriesInput {
  userId: string;
  memories: MemoryInput[];
  source?: string;
  pseudonym?: string;
}

export interface IngestMemoriesResult {
  saved: number;
  duplicates: number;
  ids: string[];
  duplicateIds: string[];
}

const MAX_MEMORIES_PER_CALL = 100;
const MAX_CONTENT_LENGTH = 12000;

function cleanString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function cleanTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((tag) => cleanString(tag, 48))
    .filter(Boolean)
    .slice(0, 12);
}

function cleanMetadata(value: unknown): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  try {
    // Keep metadata JSON-sized and avoid storing arbitrary huge blobs.
    const raw = JSON.stringify(value);
    if (raw.length > 4000) return { truncated: true };
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function parseDate(value: unknown): Date {
  if (value) {
    const date = new Date(value as any);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return new Date();
}

export async function ingestMemories(input: IngestMemoriesInput): Promise<IngestMemoriesResult> {
  const userId = cleanString(input.userId, 160);
  if (!userId) throw new Error('userId is required');
  if (!Array.isArray(input.memories)) throw new Error('memories must be an array');
  if (input.memories.length > MAX_MEMORIES_PER_CALL) {
    throw new Error(`Too many memories (${input.memories.length}); max ${MAX_MEMORIES_PER_CALL} per call`);
  }

  const source = cleanString(input.source, 64) || 'external_agent';
  const messages = await astraDb.collection('messages');
  const result: IngestMemoriesResult = { saved: 0, duplicates: 0, ids: [], duplicateIds: [] };
  const seenInBatch = new Set<string>();

  for (const raw of input.memories) {
    const item = raw && typeof raw === 'object' ? raw : {};
    const content = typeof item.content === 'string' ? item.content.trim().slice(0, MAX_CONTENT_LENGTH) : '';
    if (!content) continue;

    if (seenInBatch.has(content)) {
      result.duplicates += 1;
      continue;
    }
    seenInBatch.add(content);

    const existing = await messages.findOne({
      userId,
      content,
      type: { $in: ['memory', 'daily_dump', 'loob', 'omi_memory'] },
    });
    if (existing) {
      result.duplicates += 1;
      result.duplicateIds.push(String(existing._id || existing.id || ''));
      continue;
    }

    const createdAt = parseDate(item.createdAt ?? item.timestamp);
    const tags = cleanTags(item.tags);
    const metadata = {
      ...cleanMetadata(item.metadata),
      source: 'loob',
      origin: 'external',
      ingestor: source,
      tags,
      version: '1.0',
      hasEmbedding: false,
    };

    const doc: Record<string, any> = {
      _id: crypto.randomUUID(),
      userId,
      sessionId: userId,
      role: 'user',
      content,
      length: content.length,
      createdAt,
      timestamp: createdAt.toISOString(),
      type: 'memory',
      pseudonym: cleanString(item.pseudonym, 80) || cleanString(input.pseudonym, 80) || undefined,
      analysis:
        item.analysis && typeof item.analysis === 'object'
          ? item.analysis
          : { mood: null, topics: [], actionItems: [], sentiment: null },
      metadata,
    };

    await messages.insertOne(doc);
    result.saved += 1;
    result.ids.push(doc._id);
  }

  return result;
}
