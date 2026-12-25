// Per-companion chat history.
//
// Each companion keeps its own thread, so switching companions never throws away
// what was said. Conversations are stored under a key that includes the companion
// id, which is what stops one companion's history (or a stale global flag) from
// leaking into another's chat.

export type StoredChatRole = 'user' | 'assistant' | 'system';

export interface StoredChatMessage {
  id: string;
  role: StoredChatRole;
  content: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const MAX_STORED_MESSAGES = 100;

export function conversationStorageKey(userKey: string, companionId: string): string {
  const scope = (userKey || 'guest').trim() || 'guest';
  return `loob:conversation:${scope}:${companionId}`;
}

function isStoredMessage(value: unknown): value is StoredChatMessage {
  if (!value || typeof value !== 'object') return false;
  const m = value as Partial<StoredChatMessage>;
  return (
    typeof m.content === 'string' &&
    (m.role === 'user' || m.role === 'assistant' || m.role === 'system')
  );
}

function compact(messages: unknown[]): StoredChatMessage[] {
  const out: StoredChatMessage[] = [];
  messages.forEach((value, index) => {
    if (!isStoredMessage(value)) return;
    // System rows are context plumbing, not conversation — never keep them.
    if (value.role === 'system') return;
    out.push({
      id: typeof value.id === 'string' && value.id ? value.id : `${value.role}-${index}`,
      role: value.role,
      content: value.content,
    });
  });
  return out.slice(-MAX_STORED_MESSAGES);
}

export function loadConversation(
  storage: StorageLike | null | undefined,
  userKey: string,
  companionId: string
): StoredChatMessage[] {
  if (!storage || !companionId) return [];
  try {
    const raw = storage.getItem(conversationStorageKey(userKey, companionId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return compact(parsed);
  } catch {
    return [];
  }
}

export function saveConversation(
  storage: StorageLike | null | undefined,
  userKey: string,
  companionId: string,
  messages: unknown[]
): boolean {
  if (!storage || !companionId) return false;
  const key = conversationStorageKey(userKey, companionId);
  const clean = compact(Array.isArray(messages) ? messages : []);
  try {
    if (clean.length === 0) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify(clean));
    }
    return true;
  } catch {
    return false;
  }
}

export function clearConversation(
  storage: StorageLike | null | undefined,
  userKey: string,
  companionId: string
): void {
  if (!storage || !companionId) return;
  try {
    storage.removeItem(conversationStorageKey(userKey, companionId));
  } catch {
    /* storage unavailable */
  }
}

/**
 * What the person is told when the companion walking with them changes.
 * Both halves are shown in the chat: nothing is lost silently.
 */
export function describeCompanionSwitch(params: {
  fromName?: string | null;
  toName: string;
  restoredHistory: boolean;
}): { headline: string; detail: string } {
  const { fromName, toName, restoredHistory } = params;
  const kept = fromName ? `Your conversation with ${fromName} is saved — switch back any time.` : '';
  if (restoredHistory) {
    return {
      headline: `Now walking with ${toName}`,
      detail: `Picking up your earlier chat with ${toName}. ${kept}`.trim(),
    };
  }
  return {
    headline: `Now walking with ${toName}`,
    detail: `${fromName ? `${kept} ` : ''}${toName} is starting fresh with you.`.trim(),
  };
}
