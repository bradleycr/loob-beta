import { NextRequest } from 'next/server';
import { DELETE, GET, POST } from '../chat/history/route';
import { getSessionCookie } from '@/lib/auth';
import { getCollection } from '@/lib/astradb';

jest.mock('@/lib/auth', () => ({ getSessionCookie: jest.fn() }));
jest.mock('@/lib/astradb', () => ({ getCollection: jest.fn() }));

const mockSession = getSessionCookie as jest.Mock;
const mockGetCollection = getCollection as jest.Mock;

const userA = {
  userId: 'user-a',
  pseudonym: 'Ada',
  email: 'ada@example.com',
  isAnonymous: false,
  hasChosenCompanion: true,
  discoveredCompanions: [],
  connectedLoobricates: [],
};
const userB = { ...userA, userId: 'user-b', pseudonym: 'Bo', email: 'bo@example.com' };

function get(query: string) {
  return new NextRequest(`http://localhost/api/chat/history${query}`);
}

function post(body: any) {
  return new NextRequest('http://localhost/api/chat/history', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function del(query: string) {
  return new NextRequest(`http://localhost/api/chat/history${query}`, { method: 'DELETE' });
}

describe('/api/chat/history', () => {
  let docs: Map<string, any>;

  beforeEach(() => {
    docs = new Map();
    mockSession.mockReset();
    mockSession.mockResolvedValue(userA);
    mockGetCollection.mockReset();
    mockGetCollection.mockResolvedValue({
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
    });
  });

  it('saves and returns the signed-in owner thread for one companion', async () => {
    const saved = await POST(
      post({
        companion: 'logis',
        messages: [
          { id: 'u1', role: 'user', content: 'Where is Futura House?' },
          { id: 'a1', role: 'assistant', content: 'Nearby, on Paul-Lincke-Ufer.' },
        ],
      })
    );
    expect(saved.status).toBe(200);
    expect((await saved.json()).messages).toHaveLength(2);

    const loaded = await GET(get('?companion=logis'));
    expect(loaded.status).toBe(200);
    expect(await loaded.json()).toEqual({
      signedIn: true,
      messages: [
        { id: 'u1', role: 'user', content: 'Where is Futura House?' },
        { id: 'a1', role: 'assistant', content: 'Nearby, on Paul-Lincke-Ufer.' },
      ],
    });
  });

  it('ignores a userId in the body and files the thread under the session owner', async () => {
    await POST(
      post({
        userId: 'user-b',
        companion: 'logis',
        messages: [{ id: 'u1', role: 'user', content: 'mine' }],
      })
    );
    expect([...docs.keys()]).toEqual(['user-a::logis']);
    // And user B, signed in as themselves, cannot read it.
    mockSession.mockResolvedValue(userB);
    expect(await (await GET(get('?companion=logis&userId=user-a'))).json()).toEqual({
      signedIn: true,
      messages: [],
    });
  });

  it('keeps one thread per companion', async () => {
    await POST(
      post({ companion: 'logis', messages: [{ id: 'u1', role: 'user', content: 'to logis' }] })
    );
    await POST(
      post({
        companion: 'harmoni',
        messages: [{ id: 'u2', role: 'user', content: 'to harmoni' }],
      })
    );
    const logis = await (await GET(get('?companion=logis'))).json();
    const harmoni = await (await GET(get('?companion=harmoni'))).json();
    expect(logis.messages.map((m: any) => m.content)).toEqual(['to logis']);
    expect(harmoni.messages.map((m: any) => m.content)).toEqual(['to harmoni']);
  });

  it('answers guests with an empty local-only thread and stores nothing', async () => {
    mockSession.mockResolvedValue(null);
    const res = await GET(get('?companion=logis'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ signedIn: false, messages: [] });
    expect(mockGetCollection).not.toHaveBeenCalled();
  });

  it('rejects guest writes with 401', async () => {
    mockSession.mockResolvedValue({ ...userA, isAnonymous: true, userId: 'anon-1' });
    expect((await POST(post({ companion: 'logis', messages: [] }))).status).toBe(401);
    expect((await DELETE(del('?companion=logis'))).status).toBe(401);
  });

  it('rejects an unknown or base companion', async () => {
    expect((await GET(get('?companion=not-a-companion'))).status).toBe(400);
    expect((await POST(post({ companion: 'not-a-companion', messages: [] }))).status).toBe(400);
    expect((await POST(post({ companion: 'base-loob', messages: [] }))).status).toBe(400);
    expect((await GET(get(''))).status).toBe(400);
  });

  it('clears only the requested companion thread', async () => {
    await POST(
      post({ companion: 'logis', messages: [{ id: 'u1', role: 'user', content: 'to logis' }] })
    );
    await POST(
      post({
        companion: 'harmoni',
        messages: [{ id: 'u2', role: 'user', content: 'to harmoni' }],
      })
    );
    const res = await DELETE(del('?companion=logis'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ signedIn: true, messages: [] });
    expect((await (await GET(get('?companion=logis'))).json()).messages).toEqual([]);
    expect((await (await GET(get('?companion=harmoni'))).json()).messages).toHaveLength(1);
  });

  it('reports 500 without leaking when storage fails', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockGetCollection.mockRejectedValue(new Error('db down'));
    expect((await GET(get('?companion=logis'))).status).toBe(500);
    expect((await POST(post({ companion: 'logis', messages: [] }))).status).toBe(500);
    spy.mockRestore();
  });
});
