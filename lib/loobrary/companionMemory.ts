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
import { rankMemoryDocs } from '../memoryRetrieval';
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
  const max = Math.max(1, Math.min(Number(limit) || 4, 8));
  return rankMemoryDocs(docs, query, max, { fillRecent: true, maxContent: 320 }).map(
    ({ id, content, createdAt }) => ({ id, content, createdAt })
  );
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
