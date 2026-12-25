import {
  composeThreadPayload,
  initialThreadSyncState,
  interruptedMessage,
  liveMatchesLoaded,
  planPendingAfterLoad,
  resolveThreadScope,
  threadDisplay,
  threadKey,
  threadSignature,
  threadSyncReducer,
  toThreadMessages,
  type ThreadMessage,
  type ThreadSyncState,
} from '@/lib/chat/threadSync';

const user = (id: string, content = 'hello'): ThreadMessage => ({ id, role: 'user', content });
const assistant = (id: string, content = 'hi there'): ThreadMessage => ({
  id,
  role: 'assistant',
  content,
});

function loadedState(
  key: string,
  messages: ThreadMessage[],
  extra: Partial<ThreadSyncState> = {}
): ThreadSyncState {
  let state = threadSyncReducer(initialThreadSyncState, {
    type: 'load',
    key,
    scope: key.split('::')[0],
    companionId: key.split('::')[1],
  });
  state = threadSyncReducer(state, { type: 'loaded', key, messages });
  return { ...state, ...extra };
}

describe('resolveThreadScope', () => {
  it('keys a signed-in thread to the account, never to the guest store', () => {
    const scope = resolveThreadScope(true, 'user-1');
    expect(scope).toEqual({ signedIn: true, scope: 'account:user-1' });
    expect(threadKey(scope.scope, 'logis')).toBe('account:user-1::logis');
  });

  it('falls back to the guest scope when signed out or without an id', () => {
    expect(resolveThreadScope(false, 'user-1')).toEqual({ signedIn: false, scope: 'guest' });
    expect(resolveThreadScope(true, null)).toEqual({ signedIn: false, scope: 'guest' });
    expect(resolveThreadScope(true, '  ')).toEqual({ signedIn: false, scope: 'guest' });
  });

  it('gives two accounts on the same browser different thread keys', () => {
    const a = threadKey(resolveThreadScope(true, 'user-1').scope, 'logis');
    const b = threadKey(resolveThreadScope(true, 'user-2').scope, 'logis');
    expect(a).not.toBe(b);
  });
});

describe('loading never shows the greeting or another thread', () => {
  const key = 'account:user-1::logis';

  it('is loading before the account thread has been loaded', () => {
    let state = threadSyncReducer(initialThreadSyncState, {
      type: 'load',
      key,
      scope: 'account:user-1',
      companionId: 'logis',
    });
    const display = threadDisplay(state, key, [], { isLoading: false, hasError: false });
    expect(display.status).toBe('loading');
    expect(display.messages).toEqual([]);
    expect(display.interrupted).toBeNull();
    expect(display.error).toBeNull();
  });

  it('is loading while the saved messages are not on screen yet', () => {
    const saved = [user('u1'), assistant('a1')];
    let state = threadSyncReducer(initialThreadSyncState, {
      type: 'load',
      key,
      scope: 'account:user-1',
      companionId: 'logis',
    });
    state = threadSyncReducer(state, { type: 'loaded', key, messages: saved });
    // The chat library still holds an empty thread: show loading, not the greeting.
    const display = threadDisplay(state, key, [], { isLoading: false, hasError: false });
    expect(display.status).toBe('loading');
    expect(display.messages).toEqual([]);
  });

  it('shows the saved thread once the live messages match what was loaded', () => {
    const saved = [user('u1'), assistant('a1')];
    const state = loadedState(key, saved);
    const display = threadDisplay(state, key, saved, { isLoading: false, hasError: false });
    expect(display.status).toBe('ready');
    expect(display.messages).toEqual(saved);
  });

  it('never shows one companion thread under another companion key', () => {
    const state = loadedState(key, [user('u1'), assistant('a1')]);
    const nexusKey = 'account:user-1::nexus';
    const display = threadDisplay(state, nexusKey, [user('u1'), assistant('a1')], {
      isLoading: false,
      hasError: false,
    });
    expect(display.status).toBe('loading');
    expect(display.messages).toEqual([]);
  });

  it('never shows one account thread to the next account on the same browser', () => {
    const state = loadedState(key, [user('u1'), assistant('a1')]);
    const otherKey = 'account:user-2::logis';
    const display = threadDisplay(state, otherKey, [user('u1'), assistant('a1')], {
      isLoading: false,
      hasError: false,
    });
    expect(display.status).toBe('loading');
    expect(display.messages).toEqual([]);
  });
});

describe('switch notice matches what is on screen', () => {
  const from = 'account:user-1::nexus';
  const to = 'account:user-1::logis';

  function switchTo(messages: ThreadMessage[]) {
    let state = loadedState(from, [user('n1'), assistant('n2')]);
    state = threadSyncReducer(state, {
      type: 'load',
      key: to,
      scope: 'account:user-1',
      companionId: 'logis',
      switchContext: {
        fromName: 'Nexus',
        toName: 'Logis',
        isSwitch: true,
        returningGreeting: 'Welcome back.',
      },
    });
    return threadSyncReducer(state, { type: 'loaded', key: to, messages });
  }

  it('says the earlier chat is being picked up when the thread has saved messages', () => {
    const state = switchTo([user('u1'), assistant('a1')]);
    const display = threadDisplay(state, to, state.loaded, { isLoading: false, hasError: false });
    expect(display.notice).not.toBeNull();
    expect(display.notice?.headline).toBe('Now walking with Logis');
    expect(display.notice?.detail).toContain('Picking up your earlier chat with Logis.');
    expect(display.notice?.detail).toContain('Your conversation with Nexus is saved');
    expect(display.notice?.detail).not.toContain('starting fresh');
    expect(display.notice?.greeting).toBe('Welcome back.');
    expect(display.messages).toHaveLength(2);
  });

  it('says the companion is starting fresh when its thread is empty', () => {
    const state = switchTo([]);
    const display = threadDisplay(state, to, [], { isLoading: false, hasError: false });
    expect(display.notice?.headline).toBe('Now walking with Logis');
    expect(display.notice?.detail).toContain('Logis is starting fresh with you.');
    expect(display.notice?.detail).not.toContain('Picking up');
    expect(display.notice?.greeting).toBeNull();
  });

  it('clears the notice when a new question is sent', () => {
    const state = switchTo([user('u1'), assistant('a1')]);
    const dismissed = threadSyncReducer(state, { type: 'dismissNotice' });
    expect(dismissed.notice).toBeNull();
  });
});

describe('messages sent while the thread is loading', () => {
  const key = 'account:user-1::logis';
  const sent = user('u-new', 'are you there?');

  it('are shown at once while loading', () => {
    let state = threadSyncReducer(initialThreadSyncState, {
      type: 'load',
      key,
      scope: 'account:user-1',
      companionId: 'logis',
    });
    state = threadSyncReducer(state, { type: 'queue', key, message: sent });
    const display = threadDisplay(state, key, [], { isLoading: false, hasError: false });
    expect(display.status).toBe('loading');
    expect(display.pending).toEqual([sent]);
  });

  it('are sent once the thread is in, not dropped', () => {
    const loaded = [user('u1'), assistant('a1')];
    const plan = planPendingAfterLoad(loaded, [sent]);
    expect(plan.reload).toBe(false);
    expect(plan.toAppend).toEqual([sent]);

    let state = loadedState(key, loaded);
    state = threadSyncReducer(state, { type: 'queue', key, message: sent });
    // Before the chat library holds the loaded thread, the queued message stays pending.
    const before: any = threadDisplay(state, key, [], { isLoading: false, hasError: false });
    expect(before.pending).toEqual([sent]);
    // Once the live messages match, the pending message is still shown until appended.
    const live = [...loaded, sent];
    const after = threadDisplay(state, key, live, { isLoading: false, hasError: false });
    expect(after.status).toBe('ready');
    expect(after.messages).toEqual(live);
    expect(after.pending).toEqual([]);
    const released = threadSyncReducer(state, { type: 'releasePending', key });
    expect(released.pending).toEqual([]);
  });

  it('a question already saved by the server is not appended twice', () => {
    // Sent while loading, saved to the account, and the thread load sees it.
    const loaded = [user('u1'), assistant('a1'), sent];
    const plan = planPendingAfterLoad(loaded, [sent]);
    expect(plan.toAppend).toEqual([]);
    expect(plan.reload).toBe(true);
    const displayPending = threadSyncReducer(
      threadSyncReducer(initialThreadSyncState, {
        type: 'load',
        key,
        scope: 'account:user-1',
        companionId: 'logis',
      }),
      { type: 'queue', key, message: sent }
    );
    const state = threadSyncReducer(displayPending, { type: 'loaded', key, messages: loaded });
    const display = threadDisplay(state, key, loaded, { isLoading: false, hasError: false });
    // The question appears once, even though it is both loaded and pending.
    expect(display.messages.filter((m) => m.id === sent.id)).toHaveLength(1);
    expect(display.pending).toEqual([]);
  });
});

describe('interrupted reply after a reload mid-reply', () => {
  const key = 'account:user-1::logis';
  const thread = [user('u1'), assistant('a1'), user('u2', 'still there?')];

  it('offers Retry on the trailing question when no reply is coming', () => {
    const state = loadedState(key, thread);
    const display = threadDisplay(state, key, thread, { isLoading: false, hasError: false });
    expect(display.interrupted?.id).toBe('u2');
  });

  it('is not shown while a reply is streaming or once it arrived', () => {
    const state = loadedState(key, thread);
    expect(
      threadDisplay(state, key, thread, { isLoading: true, hasError: false }).interrupted
    ).toBeNull();
    const answered = [...thread, assistant('a2', 'yes')];
    expect(
      threadDisplay(loadedState(key, answered), key, answered, {
        isLoading: false,
        hasError: false,
      }).interrupted
    ).toBeNull();
  });

  it('leaves the existing error banner to offer its own retry', () => {
    expect(interruptedMessage(thread, { isLoading: false, hasError: true })).toBeNull();
    expect(interruptedMessage([user('u1')], { isLoading: true, hasError: false })).toBeNull();
    expect(interruptedMessage([assistant('a1')], { isLoading: false, hasError: false })).toBeNull();
  });
});

describe('load failure and retry', () => {
  const key = 'account:user-1::logis';

  it('shows an error with no stale thread beneath it', () => {
    let state = threadSyncReducer(initialThreadSyncState, {
      type: 'load',
      key,
      scope: 'account:user-1',
      companionId: 'logis',
    });
    state = threadSyncReducer(state, {
      type: 'failed',
      key,
      error: 'Could not load your chat with Logis. Check your connection and try again.',
    });
    const display = threadDisplay(state, key, [user('stale')], { isLoading: false, hasError: false });
    expect(display.status).toBe('error');
    expect(display.error).toContain('Could not load your chat with Logis');
    expect(display.messages).toEqual([]);
  });

  it('reloads the same key when asked to try again', () => {
    let state = loadedState(key, [user('u1'), assistant('a1')]);
    const reloaded = threadSyncReducer(state, {
      type: 'load',
      key,
      scope: 'account:user-1',
      companionId: 'logis',
      reload: true,
    });
    expect(reloaded.phase).toBe('loading');
    expect(reloaded.key).toBe(key);
    expect(reloaded.pending).toEqual(state.pending);
  });
});

describe('helpers', () => {
  it('normalises raw rows and drops blank or unknown ones', () => {
    const rows = toThreadMessages([
      { id: 'u1', role: 'user', content: 'hi' },
      { id: 'u1', role: 'user', content: 'hi again' },
      { role: 'assistant', content: 'hello' },
      { role: 'tool', content: 'nope' },
      { id: 'x', role: 'assistant', content: '' },
      null,
    ]);
    expect(rows).toEqual([
      { id: 'u1', role: 'user', content: 'hi' },
      { id: 'assistant-1', role: 'assistant', content: 'hello' },
    ]);
  });

  it('builds a payload without blank rows and with stable ids', () => {
    const payload = composeThreadPayload([
      { id: 'u1', role: 'user', content: 'hi' },
      { role: 'assistant', content: '   ' },
      { role: 'assistant', content: 'hello' },
    ]);
    expect(payload).toEqual([
      { id: 'u1', role: 'user', content: 'hi' },
      { id: 'assistant-2', role: 'assistant', content: 'hello' },
    ]);
  });

  it('signatures change when the thread changes and stay equal otherwise', () => {
    const a = composeThreadPayload([user('u1'), assistant('a1', 'hello')]);
    expect(threadSignature(a)).toBe(threadSignature(composeThreadPayload([user('u1'), assistant('a1', 'hello')])));
    expect(threadSignature(a)).not.toBe(threadSignature([...a, user('u2', 'again')]));
  });

  it('newChat empties the thread for the current key only', () => {
    const key = 'account:user-1::logis';
    const state = threadSyncReducer(loadedState(key, [user('u1'), assistant('a1')]), {
      type: 'newChat',
      key,
    });
    expect(state.loaded).toEqual([]);
    expect(state.phase).toBe('ready');
    const other = threadSyncReducer(loadedState(key, [user('u1')]), {
      type: 'newChat',
      key: 'account:user-1::nexus',
    });
    expect(other.loaded).toHaveLength(1);
  });

  it('liveMatchesLoaded compares by id, not by length alone', () => {
    const loaded = [user('u1'), assistant('a1')];
    expect(liveMatchesLoaded(loaded, loaded)).toBe(true);
    expect(liveMatchesLoaded([user('u1')], loaded)).toBe(false);
    expect(liveMatchesLoaded([assistant('a1'), user('u1')], loaded)).toBe(false);
    expect(liveMatchesLoaded([user('other')], [user('u1')])).toBe(false);
  });
});
