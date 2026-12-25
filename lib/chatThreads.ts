// Server-side chat threads.
//
// One thread per (signed-in account, companion), stored in its own collection so
// the chat list survives a reload, a new browser and a new sign-in. Guests keep
// their thread in the browser (lib/companions/conversations.ts) and never write
// here. Nothing in this module accepts a user id from the caller: the account id
// always comes from the verified server session.

import { getCollection } from './astradb';

export const CHAT_THREADS_COLLECTION = 'chatThreads';
export const MAX_THREAD_MESSAGES = 100;

export type ThreadRole = 'user' | 'assistant';

export interface ThreadMessage {
  id: string;
  role: ThreadRole;
  content: string;
}

export function threadDocId(userId: string, companionId: string): string {
  return `${userId}::${companionId}`;
}

/** Keep only real user/assistant rows, dedupe by id, keep the newest window. */
export function normalizeThreadMessages(raw: unknown): ThreadMessage[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ThreadMessage[] = [];
  raw.forEach((value) => {
    if (!value || typeof value !== 'object') return;
    const m = value as Partial<ThreadMessage>;
    if (m.role !== 'user' && m.role !== 'assistant') return;
    if (typeof m.content !== 'string' || m.content.length === 0) return;
    const id = typeof m.id === 'string' && m.id ? m.id : `${m.role}-${out.length}`;
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, role: m.role, content: m.content });
  });
  return out.slice(-MAX_THREAD_MESSAGES);
}

export async function loadChatThread(userId: string, companionId: string): Promise<ThreadMessage[]> {
  if (!userId || !companionId) return [];
  const threads = await getCollection(CHAT_THREADS_COLLECTION);
  const doc = await threads.findOne({ _id: threadDocId(userId, companionId) });
  if (!doc) return [];
  // A doc whose userId does not match the caller is never returned.
  if (doc.userId && doc.userId !== userId) return [];
  return normalizeThreadMessages(doc.messages);
}

export async function appendChatThreadMessages(
  userId: string,
  companionId: string,
  incoming: unknown
): Promise<ThreadMessage[]> {
  if (!userId || !companionId) return [];
  const threads = await getCollection(CHAT_THREADS_COLLECTION);
  const _id = threadDocId(userId, companionId);
  const existing = await threads.findOne({ _id });
  const merged = normalizeThreadMessages([
    ...(existing && Array.isArray(existing.messages) ? existing.messages : []),
    ...(Array.isArray(incoming) ? incoming : []),
  ]);
  const record = {
    _id,
    userId,
    companionId,
    messages: merged,
    updatedAt: new Date().toISOString(),
  };
  if (existing) {
    await threads.updateOne({ _id }, { $set: record });
  } else {
    await threads.insertOne(record);
  }
  return merged;
}

export async function clearChatThread(userId: string, companionId: string): Promise<void> {
  if (!userId || !companionId) return;
  const threads = await getCollection(CHAT_THREADS_COLLECTION);
  await threads.deleteOne({ _id: threadDocId(userId, companionId) });
}
