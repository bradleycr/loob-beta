// Companion memory grounding for agent-to-agent conversations.
//
// Loob agents speak for a human through that human's chosen companion (Logis,
// Harmoni, …). Those companions also know the human's Memory Bank — the notes
// and daily dumps saved in the `messages` collection. This module resolves the
// speaker's companion and pulls a few relevant, private memories for the
// negotiation prompt, so the transcript sounds like someone who actually knows
// its human instead of a generic negotiator.

import { baseLoobCompanion, getCompanionById, type CompanionData } from '../companions';
import { getDb } from '../db/index';
import type { Agent } from './types';

export interface MemorySnippet {
  id: string;
  content: string;
  createdAt?: string;
}

export interface AgentOwnerContext {
  companion: CompanionData;
  companionId: string;
  memories: MemorySnippet[];
  /** Free-text self-description from the owner's account, when present. */
  ownerDescription?: string;
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'of', 'to', 'in', 'on', 'for', 'with',
  'is', 'are', 'was', 'were', 'be', 'been', 'am', 'do', 'does', 'did', 'have', 'has', 'had',
  'i', 'me', 'my', 'you', 'your', 'we', 'our', 'they', 'their', 'it', 'this', 'that', 'these',
  'those', 'what', 'which', 'who', 'how', 'when', 'where', 'why', 'can', 'could', 'should',
  'would', 'will', 'about', 'from', 'at', 'by', 'as', 'not', 'no', 'so', 'just', 'please',
]);

function tokenize(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

function memoryTime(doc: any): number {
  const raw = doc?.createdAt || doc?.timestamp || 0;
  const time = new Date(raw).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function textOf(doc: any): string {
  return typeof doc?.content === 'string' ? doc.content.replace(/\s+/g, ' ').trim() : '';
}

function isMemoryDoc(doc: any): boolean {
  if (!doc || typeof doc !== 'object') return false;
  if (doc.role === 'assistant') return false;
  if (doc.type === 'chat' || doc.type === 'message') return false;
  return textOf(doc).length > 0;
}

/**
 * Pure ranking helper (exported for tests). Picks keyword-relevant memories,
 * then fills with the freshest notes so a companion always has some grounding
 * when the Memory Bank is not empty.
 */
export function rankMemoriesForPrompt(
  docs: any[],
  query: string,
  limit = 4
): MemorySnippet[] {
  const max = Math.max(1, Math.min(limit, 8));
  const candidates = (Array.isArray(docs) ? docs : [])
    .filter(isMemoryDoc)
    .map((doc) => ({
      id: String(doc._id || doc.id || ''),
      content: textOf(doc).slice(0, 320),
      createdAt: doc.createdAt || doc.timestamp || undefined,
      time: memoryTime(doc),
      tokens: new Set(tokenize(textOf(doc))),
    }));

  const queryTokens = tokenize(query);
  const scored = candidates
    .map((candidate) => {
      let score = 0;
      for (const token of queryTokens) {
        if (candidate.tokens.has(token)) score += 1;
        else if (candidate.content.toLowerCase().includes(token)) score += 0.5;
      }
      return { candidate, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.candidate.time - a.candidate.time;
    });

  const picked: typeof scored[number]['candidate'][] = [];
  const seen = new Set<string>();
  const add = (candidate: typeof candidates[number]) => {
    if (seen.has(candidate.content) || picked.length >= max) return;
    seen.add(candidate.content);
    picked.push(candidate);
  };

  for (const entry of scored) add(entry.candidate);

  // If the query has few/no matches, keep the newest notes so the conversation
  // still reflects what the companion knows.
  if (picked.length < Math.min(2, max)) {
    const newest = [...candidates].sort((a, b) => b.time - a.time);
    for (const candidate of newest) {
      if (picked.length >= Math.min(2, max)) break;
      add(candidate);
    }
  }

  return picked.map(({ id, content, createdAt }) => ({ id, content, createdAt }));
}

/** Resolve the companion that speaks for an agent: explicit choice first, then the owner's active companion. */
export async function resolveCompanionForAgent(
  agent: Agent
): Promise<{ companion: CompanionData; companionId: string }> {
  const direct = getCompanionById(agent?.companionId);
  if (direct) return { companion: direct, companionId: direct.id };

  try {
    const users = await (getDb() as any).collection('usersandloobricates');
    const user = await users.findOne({ _id: agent.ownerId, dataType: 'userAccount' });
    const raw = user?.activeCompanion;
    const activeId = typeof raw === 'string' ? raw : raw?.id;
    const active = getCompanionById(activeId);
    if (active) return { companion: active, companionId: active.id };
  } catch {
    /* account lookup is best-effort */
  }

  return { companion: baseLoobCompanion, companionId: baseLoobCompanion.id };
}

async function loadOwnerMemories(userId: string, query: string, limit: number): Promise<MemorySnippet[]> {
  if (!userId) return [];
  try {
    const messages = await (getDb() as any).collection('messages');
    const cursor = messages.find(
      {
        $or: [
          { userId },
          { sessionId: userId, userId: { $exists: false } },
        ],
      },
      { limit: 200 }
    );
    const docs: any[] = (await cursor.toArray()) || [];
    return rankMemoriesForPrompt(docs, query, limit);
  } catch {
    return [];
  }
}

/** Load the speaking companion and a small private memory slice for a human agent. */
export async function loadAgentOwnerContext(
  agent: Agent,
  query: string,
  limit = 4
): Promise<AgentOwnerContext> {
  const [{ companion, companionId }, memories] = await Promise.all([
    resolveCompanionForAgent(agent),
    loadOwnerMemories(agent.ownerId, query, limit),
  ]);

  let ownerDescription = '';
  try {
    const users = await (getDb() as any).collection('usersandloobricates');
    const user = await users.findOne({ _id: agent.ownerId, dataType: 'userAccount' });
    ownerDescription =
      typeof user?.description === 'string' ? user.description.trim().slice(0, 400) : '';
  } catch {
    /* best-effort */
  }

  return { companion, companionId, memories, ownerDescription };
}

/** Prompt-ready block listing what this agent's companion knows about its human. */
export function formatOwnerContextForPrompt(agent: Agent, ctx: AgentOwnerContext): string {
  const lines: string[] = [];
  if (agent.description) lines.push(`- Profile: ${agent.description.trim().slice(0, 360)}`);
  if (ctx.ownerDescription) lines.push(`- About ${agent.name}: ${ctx.ownerDescription}`);
  if (ctx.memories.length) {
    for (const memory of ctx.memories) lines.push(`- ${memory.content}`);
  }
  if (!lines.length) {
    lines.push('- No saved Memory Bank notes yet; rely only on the resource and the person\'s side of the deal.');
  }
  return lines.join('\n');
}

export function memoryQueryForResource(resource: {
  title?: string;
  description?: string;
  kind?: string;
  tags?: string[];
  location?: { label?: string };
  lendingTerms?: { notes?: string };
}): string {
  return [
    resource?.title,
    resource?.description,
    resource?.kind,
    ...(Array.isArray(resource?.tags) ? resource.tags : []),
    resource?.location?.label,
    resource?.lendingTerms?.notes,
  ]
    .filter(Boolean)
    .join(' ');
}
