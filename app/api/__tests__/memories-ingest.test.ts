import { NextRequest } from 'next/server';
import { randomUUID } from 'crypto';
import { POST } from '../memories/ingest/route';
import { createSessionToken, SESSION_COOKIE_NAME } from '../../../lib/sessionToken';

process.env.LOOB_MEMORY_INGEST_KEY = 'test-service-key';

if (typeof globalThis.crypto.randomUUID !== 'function') {
  Object.defineProperty(globalThis.crypto, 'randomUUID', { value: randomUUID, configurable: true });
}

function getPath(doc: any, path: string) {
  return path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), doc);
}

function matches(doc: any, query: any): boolean {
  if (!query || typeof query !== 'object') return true;
  return Object.entries(query).every(([key, condition]) => {
    if (key === '$or') return (condition as any[]).some((q) => matches(doc, q));
    if (key === '$and') return (condition as any[]).every((q) => matches(doc, q));
    const actual = getPath(doc, key);
    if (condition && typeof condition === 'object' && !Array.isArray(condition)) {
      const c = condition as any;
      if ('$in' in c) return c.$in.includes(actual);
      if ('$exists' in c) return c.$exists ? actual !== undefined : actual === undefined;
      if ('$ne' in c) return actual !== c.$ne;
    }
    return actual === condition;
  });
}

jest.mock('@/lib/astradb', () => {
  let docs: any[] = [];
  const collection = async (name: string) => ({
    findOne: async (query: any) =>
      docs.find((doc) => doc.__collection === name && matches(doc, query)) || null,
    find: (query: any) => ({
      toArray: async () => docs.filter((doc) => doc.__collection === name && matches(doc, query)),
    }),
    insertOne: async (doc: any) => {
      docs.push({ ...doc, __collection: name });
      return { insertedId: doc._id };
    },
  });
  return {
    astraDb: { collection },
    __reset: () => {
      docs = [];
    },
    __docs: () => docs,
  };
});

const db = jest.requireMock('@/lib/astradb') as {
  __reset: () => void;
  __docs: () => any[];
};

function post(body: any) {
  return POST(
    new NextRequest('http://localhost/api/memories/ingest', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer test-service-key' },
      body: JSON.stringify(body),
    })
  );
}

function sessionPost(body: any, userId: string) {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const token = createSessionToken({
    userId,
    pseudonym: 'Ada',
    email: 'ada@example.com',
    isAnonymous: false,
    hasChosenCompanion: true,
    discoveredCompanions: [],
    connectedLoobricates: [],
  } as any);
  return POST(
    new NextRequest('http://localhost/api/memories/ingest', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      },
      body: JSON.stringify(body),
    })
  );
}

describe('/api/memories/ingest', () => {
  beforeEach(() => db.__reset());

  it('rejects unauthenticated ingest and cross-account session ingest', async () => {
    const unauthenticated = await POST(
      new NextRequest('http://localhost/api/memories/ingest', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId: 'u1', content: 'No auth' }),
      }),
    );
    expect(unauthenticated.status).toBe(401);

    const crossAccount = await sessionPost({ userId: 'u2', content: 'Wrong account' }, 'u1');
    expect(crossAccount.status).toBe(403);

    const ownAccount = await sessionPost({ content: 'My own note' }, 'u1');
    expect(ownAccount.status).toBe(200);
    const payload = await ownAccount.json();
    expect(payload.userId).toBe('u1');
    expect(payload.saved).toBe(1);
    expect(db.__docs()).toHaveLength(1);
    expect(db.__docs()[0]).toMatchObject({ userId: 'u1', content: 'My own note' });
  });

  it('requires a user', async () => {
    const res = await post({ memories: [{ content: 'x' }] });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/userId/);
  });

  it('requires content', async () => {
    const res = await post({ userId: 'u1', memories: [] });
    expect(res.status).toBe(400);
  });

  it('saves memory notes with external-agent provenance and dedupes', async () => {
    const first = await post({
      userId: 'u1',
      source: 'claude-code',
      memories: [
        { content: 'Prefers tools returned on Sundays', tags: ['preference'] },
        { content: '  Prefers tools returned on Sundays  ' },
        { content: 'Works on the Berlin AI Node event in January', createdAt: '2026-01-04T10:00:00.000Z' },
      ],
    });
    expect(first.status).toBe(200);
    const payload = await first.json();
    expect(payload.saved).toBe(2);
    expect(payload.duplicates).toBe(1);
    expect(payload.ids).toHaveLength(2);

    const stored = db.__docs().filter((doc) => doc.__collection === 'messages');
    expect(stored).toHaveLength(2);
    expect(stored[0]).toMatchObject({
      userId: 'u1',
      sessionId: 'u1',
      type: 'memory',
      content: 'Prefers tools returned on Sundays',
      metadata: { source: 'loob', origin: 'external', ingestor: 'claude-code', tags: ['preference'] },
    });
    expect(stored[1].createdAt.toISOString()).toBe('2026-01-04T10:00:00.000Z');

    const again = await post({ userId: 'u1', content: 'Prefers tools returned on Sundays' });
    expect(again.status).toBe(200);
    const second = await again.json();
    expect(second.saved).toBe(0);
    expect(second.duplicates).toBe(1);
    expect(db.__docs().filter((doc) => doc.__collection === 'messages')).toHaveLength(2);
  });

  it('resolves the user by email', async () => {
    db.__docs().push({
      __collection: 'usersandloobricates',
      _id: 'user-by-email',
      email: 'ada@example.com',
      dataType: 'userAccount',
    });
    const res = await post({
      email: 'ada@example.com',
      content: 'Building a community tool library',
    });
    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload.userId).toBe('user-by-email');
    expect(payload.saved).toBe(1);
  });
});
