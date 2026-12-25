// Thread sync rules for the chat surface.
//
// Signed-in people: the account's saved thread is the truth. The browser never
// stores or reads a signed-in thread in localStorage, and the server load runs
// again on every companion and account change (no one-time "already loaded" flag),
// so a saved chat comes back after a companion switch, a sign-out and sign-in, or
// in a new browser. Nothing is rendered as a thread until the thread for the
// current key has loaded, so one companion's or one account's thread can never be
// shown under another.
//
// Guests keep their thread in localStorage under the guest scope only.
//
// Everything here is pure so the rules can be tested without rendering the chat.

import { describeCompanionSwitch } from '@/lib/companions/conversations';

export type ThreadRole = 'user' | 'assistant' | 'system' | 'data';

export interface ThreadMessage {
  id: string;
  role: ThreadRole;
  content: string;
}

/** Anything shaped like a chat row (the chat library's own message type fits). */
export interface ChatLike {
  id?: string;
  role: string;
  content: string;
}

export interface ThreadNotice {
  headline: string;
  detail: string;
  greeting?: string | null;
}

export type ThreadPhase = 'loading' | 'ready' | 'error';

export interface ThreadScope {
  signedIn: boolean;
  /** `account:<userId>` for signed-in people, `guest` for everyone else. */
  scope: string;
}

export interface SwitchContext {
  fromName: string | null;
  toName: string;
  isSwitch: boolean;
  returningGreeting: string | null;
}

export interface ThreadSyncState {
  key: string | null;
  scope: string | null;
  companionId: string | null;
  phase: ThreadPhase;
  error: string | null;
  notice: ThreadNotice | null;
  /** What the truth (server or guest storage) said for this key. Display waits for live messages to start with this. */
  loaded: ThreadMessage[];
  /** Messages sent while the thread was loading; shown at once and released once the thread is in. */
  pending: ThreadMessage[];
  switchContext: SwitchContext | null;
}

export const initialThreadSyncState: ThreadSyncState = {
  key: null,
  scope: null,
  companionId: null,
  phase: 'loading',
  error: null,
  notice: null,
  loaded: [],
  pending: [],
  switchContext: null,
};

export function resolveThreadScope(
  isSignedIn: boolean,
  userId: string | number | null | undefined
): ThreadScope {
  if (isSignedIn && userId !== null && userId !== undefined && String(userId).trim() !== '') {
    return { signedIn: true, scope: `account:${String(userId).trim()}` };
  }
  return { signedIn: false, scope: 'guest' };
}

export function threadKey(scope: string, companionId: string): string {
  return `${scope}::${companionId}`;
}

export function createMessageId(prefix = 'msg'): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto;
  const rand =
    cryptoObj && typeof cryptoObj.randomUUID === 'function'
      ? cryptoObj.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

export function toThreadMessages(raw: unknown): ThreadMessage[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ThreadMessage[] = [];
  for (const value of raw) {
    if (!value || typeof value !== 'object') continue;
    const m = value as Partial<ThreadMessage>;
    if (m.role !== 'user' && m.role !== 'assistant') continue;
    if (typeof m.content !== 'string' || m.content.length === 0) continue;
    const id = typeof m.id === 'string' && m.id ? m.id : `${m.role}-${out.length}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, role: m.role, content: m.content });
  }
  return out;
}

/** Signature of a thread, used to avoid posting the same conversation twice. */
export function threadSignature(list: Array<{ id?: string; role?: string; content?: string }>): string {
  const parts: string[] = [];
  for (const m of list) {
    if (!m || typeof m.content !== 'string' || m.content.trim().length === 0) continue;
    parts.push(`${m.role}:${m.id}:${m.content.length}`);
  }
  return parts.join('|');
}

/** Real chat rows only, with stable ids, ready for the server or storage. */
export function composeThreadPayload(
  list: Array<{ id?: string; role?: string; content?: string }>
): ThreadMessage[] {
  const out: ThreadMessage[] = [];
  list.forEach((m, index) => {
    if (!m) return;
    if (m.role !== 'user' && m.role !== 'assistant') return;
    if (typeof m.content !== 'string' || m.content.trim().length === 0) return;
    out.push({
      id: typeof m.id === 'string' && m.id ? m.id : `${m.role}-${index}`,
      role: m.role,
      content: m.content,
    });
  });
  return out;
}

export interface PendingPlan {
  /** Queued messages the thread does not have yet; append these in order. */
  toAppend: ThreadMessage[];
  /** The thread already ends on a queued question with no reply: ask for the reply instead of appending. */
  reload: boolean;
}

/**
 * Decide what to do with messages sent while the thread was loading. A question
 * already saved by the server is never appended a second time.
 */
export function planPendingAfterLoad(
  serverMessages: ThreadMessage[],
  pending: ThreadMessage[]
): PendingPlan {
  if (pending.length === 0) return { toAppend: [], reload: false };
  const seen = new Set(serverMessages.map((m) => m.id));
  const toAppend = pending.filter((m) => !seen.has(m.id));
  const merged = [...serverMessages, ...toAppend];
  const last = merged[merged.length - 1];
  const reload =
    toAppend.length === 0 &&
    !!last &&
    last.role === 'user' &&
    pending.some((m) => m.id === last.id);
  return { toAppend, reload };
}

/** The trailing question with no reply — the reply never finished, so offer Retry on it. */
export function interruptedMessage<T extends ChatLike>(
  messages: T[],
  verdict: { isLoading: boolean; hasError: boolean }
): T | null {
  if (verdict.isLoading || verdict.hasError) return null;
  const last = messages[messages.length - 1];
  if (last && last.role === 'user') return last;
  return null;
}

/** True when the live messages begin with exactly what the truth said. */
export function liveMatchesLoaded(
  live: Array<{ id?: string }>,
  loaded: ThreadMessage[]
): boolean {
  if (live.length < loaded.length) return false;
  for (let i = 0; i < loaded.length; i += 1) {
    if (live[i]?.id !== loaded[i].id) return false;
  }
  return true;
}

export type ThreadSyncAction =
  | {
      type: 'load';
      key: string;
      scope: string;
      companionId: string;
      switchContext?: SwitchContext | null;
      /** true when the person asked to load again (Retry on a failed load). */
      reload?: boolean;
    }
  | { type: 'loaded'; key: string; messages: ThreadMessage[] }
  | { type: 'failed'; key: string; error: string }
  | { type: 'queue'; key: string; message: ThreadMessage }
  | { type: 'releasePending'; key: string }
  | { type: 'newChat'; key: string }
  | { type: 'dismissNotice' };

export function threadSyncReducer(
  state: ThreadSyncState,
  action: ThreadSyncAction
): ThreadSyncState {
  switch (action.type) {
    case 'load': {
      if (action.key === state.key && !action.reload) return state;
      const sameKey = action.key === state.key;
      return {
        key: action.key,
        scope: action.scope,
        companionId: action.companionId,
        phase: 'loading',
        error: null,
        notice: sameKey ? state.notice : null,
        loaded: sameKey ? state.loaded : [],
        pending: sameKey ? state.pending : [],
        switchContext:
          action.switchContext !== undefined
            ? action.switchContext
            : sameKey
              ? state.switchContext
              : null,
      };
    }
    case 'loaded': {
      if (action.key !== state.key) return state;
      const restored = action.messages.length > 0;
      const ctx = state.switchContext;
      const notice: ThreadNotice | null =
        ctx && ctx.isSwitch
          ? {
              ...describeCompanionSwitch({
                fromName: ctx.fromName,
                toName: ctx.toName,
                restoredHistory: restored,
              }),
              greeting: restored ? ctx.returningGreeting : null,
            }
          : null;
      return {
        ...state,
        phase: 'ready',
        error: null,
        notice,
        loaded: action.messages,
      };
    }
    case 'failed': {
      if (action.key !== state.key) return state;
      return { ...state, phase: 'error', error: action.error, notice: null, loaded: [] };
    }
    case 'queue': {
      if (action.key !== state.key) return state;
      if (state.pending.some((m) => m.id === action.message.id)) return state;
      return { ...state, pending: [...state.pending, action.message] };
    }
    case 'releasePending': {
      if (action.key !== state.key) return state;
      if (state.pending.length === 0) return state;
      return { ...state, pending: [] };
    }
    case 'newChat': {
      if (action.key !== state.key) return state;
      return {
        ...state,
        phase: 'ready',
        error: null,
        notice: null,
        loaded: [],
        pending: [],
      };
    }
    case 'dismissNotice': {
      if (!state.notice) return state;
      return { ...state, notice: null };
    }
    default:
      return state;
  }
}

export interface ThreadDisplay<T extends ChatLike> {
  /** What the thread area should say it is doing right now. */
  status: ThreadPhase;
  /** The visible thread. Empty until the thread for this key has loaded. */
  messages: T[];
  /** Messages the person just sent while the thread was loading. */
  pending: ThreadMessage[];
  notice: ThreadNotice | null;
  error: string | null;
  /** Trailing question with no reply, when nothing is in flight. */
  interrupted: T | null;
}

/**
 * What to render for `key`: never the live messages for a different companion or
 * account, never the greeting while the account's thread is still loading.
 */
export function threadDisplay<T extends ChatLike>(
  state: ThreadSyncState,
  key: string | null,
  live: T[],
  verdict: { isLoading: boolean; hasError: boolean }
): ThreadDisplay<T> {
  if (!key || state.key !== key) {
    return { status: 'loading', messages: [], pending: [], notice: null, error: null, interrupted: null };
  }
  if (state.phase === 'error') {
    return { status: 'error', messages: [], pending: [], notice: null, error: state.error, interrupted: null };
  }
  if (state.phase === 'loading' || !liveMatchesLoaded(live, state.loaded)) {
    return {
      status: 'loading',
      messages: [],
      pending: state.pending,
      notice: null,
      error: null,
      interrupted: null,
    };
  }
  const liveIds = new Set(live.map((m) => m.id));
  return {
    status: 'ready',
    messages: live,
    pending: state.pending.filter((m) => !liveIds.has(m.id)),
    notice: state.notice,
    error: null,
    interrupted: interruptedMessage(live, verdict),
  };
}
