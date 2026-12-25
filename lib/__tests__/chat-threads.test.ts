import { getCollection } from '@/lib/astradb';
import {
  appendChatThreadMessages,
  clearChatThread,
  loadChatThread,
  normalizeThreadMessages,
  threadDocId,
  MAX_THREAD_MESSAGES,
} from '@/lib/chatThreads';

jest.mock('@/lib/astradb', () => ({ getCollection: jest.fn() }));

const mockGetCollection = getCollection as jest.Mock;

function makeStore() {
  const docs = new Map<string, any>();
  return {
    docs,
    collection: {
      findOne: jest.fn(async (q: any) => docs.get(q._id) ?? null),
      insertOne: jest.fn(async (doc: any) => {
        docs.set(doc._id, JSON.parse(JSON.stringify(doc)));
        return { insertedId: doc._id };
      }),
      updateOne: jest.fn(async (q: any, update: any) => {
        const current = docs.get(q._id);
        if (!current) return { matchedCount: 0 };
        docs.set(q._id, { ...current, ...JSON.parse(JSON.stringify(update.$set)) });
        return { matchedCount: 1 };
      }),
      deleteOne: jest.fn(async (q: any) => {
        const had = docs.delete(q._id);
        return { deletedCount: had ? 1 : 0 };
      }),
    },
  };
}

describe('chatThreads', () => {
  let store: ReturnType<typeof makeStore>;

  beforeEach(() => {
    store = makeStore();
    mockGetCollection.mockReset();
    mockGetCollection.mockResolvedValue(store.collection);
  });

  it('keys a thread by account and companion', () => {
    expect(threadDocId('user-a', 'logis')).toBe('user-a::logis');
    expect(threadDocId('user-a', 'harmoni')).not.toBe(threadDocId('user-a', 'logis'));
  });

  it('drops junk and duplicate ids and keeps only user/assistant turns', () => {
    const out = normalizeThreadMessages([
      { id: '1', role: 'user', content: 'hello' },
      { id: '1', role: 'user', content: 'hello again' },
      { id: '2', role: 'system', content: 'nope' },
      { id: '3', role: 'assistant', content: '' },
      null,
      'text',
      { id: '4', role: 'assistant', content: 'hi' },
    ]);
    expect(out).toEqual([
      { id: '1', role: 'user', content: 'hello' },
      { id: '4', role: 'assistant', content: 'hi' },
    ]);
  });

  it('keeps only the newest messages when a thread grows past the cap', () => {
    const many = Array.from({ length: MAX_THREAD_MESSAGES + 25 }, (_, i) => ({
      id: `m-${i}`,
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `turn ${i}`,
    }));
    const out = normalizeThreadMessages(many);
    expect(out).toHaveLength(MAX_THREAD_MESSAGES);
    expect(out[0].id).toBe('m-25');
    expect(out[out.length - 1].id).toBe(`m-${MAX_THREAD_MESSAGES + 24}`);
  });

  it('appends to an existing thread instead of replacing it', async () => {
    await appendChatThreadMessages('user-a', 'logis', [
      { id: 'u1', role: 'user', content: 'first' },
      { id: 'a1', role: 'assistant', content: 'reply' },
    ]);
    const merged = await appendChatThreadMessages('user-a', 'logis', [
      { id: 'u2', role: 'user', content: 'second' },
    ]);
    expect(merged.map((m) => m.id)).toEqual(['u1', 'a1', 'u2']);
    expect(store.collection.insertOne).toHaveBeenCalledTimes(1);
    expect(store.collection.updateOne).toHaveBeenCalledTimes(1);
    const stored = await loadChatThread('user-a', 'logis');
    expect(stored.map((m) => m.content)).toEqual(['first', 'reply', 'second']);
  });

  it('keeps two companions of the same account in separate threads', async () => {
    await appendChatThreadMessages('user-a', 'logis', [
      { id: 'u1', role: 'user', content: 'to logis' },
    ]);
    await appendChatThreadMessages('user-a', 'harmoni', [
      { id: 'u2', role: 'user', content: 'to harmoni' },
    ]);
    expect((await loadChatThread('user-a', 'logis')).map((m) => m.content)).toEqual([
      'to logis',
    ]);
    expect((await loadChatThread('user-a', 'harmoni')).map((m) => m.content)).toEqual([
      'to harmoni',
    ]);
  });

  it('never returns a thread stored under another account id', async () => {
    store.docs.set('user-a::logis', {
      _id: 'user-a::logis',
      userId: 'user-b',
      messages: [{ id: 'x', role: 'user', content: 'stolen' }],
    });
    expect(await loadChatThread('user-a', 'logis')).toEqual([]);
  });

  it('clears one thread without touching the other', async () => {
    await appendChatThreadMessages('user-a', 'logis', [
      { id: 'u1', role: 'user', content: 'to logis' },
    ]);
    await appendChatThreadMessages('user-a', 'harmoni', [
      { id: 'u2', role: 'user', content: 'to harmoni' },
    ]);
    await clearChatThread('user-a', 'logis');
    expect(await loadChatThread('user-a', 'logis')).toEqual([]);
    expect((await loadChatThread('user-a', 'harmoni')).map((m) => m.content)).toEqual([
      'to harmoni',
    ]);
  });

  it('does nothing without an account or companion id', async () => {
    expect(await loadChatThread('', 'logis')).toEqual([]);
    expect(await appendChatThreadMessages('user-a', '', [{ id: 'u1', role: 'user', content: 'x' }])).toEqual([]);
    await clearChatThread('', 'logis');
    expect(mockGetCollection).not.toHaveBeenCalled();
  });
});
