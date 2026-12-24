import { NextRequest } from 'next/server';
import { GET as listDumps, POST as saveDump } from '../daily-dumps/route';
import { GET as dumpStatus, POST as saveStatusDump } from '../daily-dumps/today/route';
import { createSessionToken, SESSION_COOKIE_NAME } from '../../../lib/sessionToken';

process.env.LOOB_MEMORY_INGEST_KEY = 'test-service-key';

jest.mock('@/lib/astradb', () => {
  let docs: any[] = [];

  const matches = (doc: any, query: any): boolean => {
    if (!query || typeof query !== 'object') return true;
    return Object.entries(query).every(([key, condition]) => {
      if (key === '$or') return (condition as any[]).some((q) => matches(doc, q));
      if (key === '$and') return (condition as any[]).every((q) => matches(doc, q));
      const actual = doc[key];
      if (condition && typeof condition === 'object' && !Array.isArray(condition)) {
        const c = condition as any;
        if ('$in' in c) return c.$in.includes(actual);
        if ('$exists' in c) return c.$exists ? actual !== undefined : actual === undefined;
        if ('$ne' in c) return actual !== c.$ne;
        if ('$gte' in c) {
          const left = new Date(actual).getTime();
          const right = new Date(c.$gte).getTime();
          return Number.isFinite(left) && Number.isFinite(right) && left >= right;
        }
      }
      return actual === condition;
    });
  };

  const collection = async () => ({
    findOne: async (query: any) => docs.find((doc) => matches(doc, query)) || null,
    find: (query: any) => ({
      toArray: async () => docs.filter((doc) => matches(doc, query)),
    }),
    insertOne: async (doc: any) => {
      docs.push({ ...doc });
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

jest.mock('@/lib/openai-client', () => ({
  openai: {
    embeddings: {
      create: jest.fn().mockResolvedValue({ data: [{ embedding: [0.1, 0.2] }] }),
    },
  },
}));

const db = jest.requireMock('@/lib/astradb') as {
  __reset: () => void;
  __docs: () => any[];
};

function sessionCookie(userId: string) {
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
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

function sessionRequest(url: string, userId: string, init: { method?: string; body?: any } = {}) {
  return new NextRequest(url, {
    method: init.method || 'GET',
    headers: {
      cookie: sessionCookie(userId),
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
}

describe('/api/daily-dumps authentication', () => {
  beforeEach(() => {
    db.__reset();
  });

  it('rejects unauthenticated reads and writes without touching the database', async () => {
    const read = await listDumps(new NextRequest('http://localhost/api/daily-dumps?userId=user-a'));
    expect(read.status).toBe(401);

    const write = await saveDump(
      new NextRequest('http://localhost/api/daily-dumps', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId: 'user-a', content: 'Should not save' }),
      }),
    );
    expect(write.status).toBe(401);
    expect(db.__docs()).toHaveLength(0);
  });

  it('blocks cross-account reads and writes even with a valid session', async () => {
    db.__docs().push({ _id: 'a1', userId: 'user-a', content: 'Mine', type: 'daily_dump' });

    const read = await listDumps(
      sessionRequest('http://localhost/api/daily-dumps?userId=user-a', 'user-b'),
    );
    expect(read.status).toBe(403);

    const write = await saveDump(
      sessionRequest('http://localhost/api/daily-dumps', 'user-b', {
        method: 'POST',
        body: { userId: 'user-a', content: 'Injected' },
      }),
    );
    expect(write.status).toBe(403);
    expect(db.__docs()).toHaveLength(1);
  });

  it('lets a signed-in account read and write only its own memories', async () => {
    db.__docs().push(
      { _id: 'a1', userId: 'user-a', content: 'Mine', type: 'daily_dump', createdAt: new Date() },
      { _id: 'b1', userId: 'user-b', content: 'Theirs', type: 'daily_dump', createdAt: new Date() },
    );

    const read = await listDumps(
      sessionRequest('http://localhost/api/daily-dumps?userId=user-a', 'user-a'),
    );
    expect(read.status).toBe(200);
    expect(await read.json()).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'a1' })]));
    expect((await listDumps(sessionRequest('http://localhost/api/daily-dumps', 'user-a'))).status).toBe(200);

    const write = await saveDump(
      sessionRequest('http://localhost/api/daily-dumps', 'user-a', {
        method: 'POST',
        body: { content: 'My note' },
      }),
    );
    expect(write.status).toBe(200);
    expect(db.__docs()).toEqual(
      expect.arrayContaining([expect.objectContaining({ userId: 'user-a', content: 'My note' })]),
    );
  });

  it('still allows the shared service key to target an explicit account', async () => {
    const write = await saveDump(
      new NextRequest('http://localhost/api/daily-dumps', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer test-service-key',
        },
        body: JSON.stringify({ userId: 'user-a', content: 'Service note' }),
      }),
    );
    expect(write.status).toBe(200);
    expect(db.__docs()[0]).toEqual(expect.objectContaining({ userId: 'user-a', content: 'Service note' }));
  });
});

describe('/api/daily-dumps/today authentication', () => {
  beforeEach(() => {
    db.__reset();
  });

  it('rejects unauthenticated status reads and writes without touching the database', async () => {
    const read = await dumpStatus(
      new NextRequest('http://localhost/api/daily-dumps/today?userId=user-a'),
    );
    expect(read.status).toBe(401);

    const write = await saveStatusDump(
      new NextRequest('http://localhost/api/daily-dumps/today', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId: 'user-a', content: 'Should not save' }),
      }),
    );
    expect(write.status).toBe(401);
    expect(db.__docs()).toHaveLength(0);
  });

  it('blocks cross-account status reads and writes even with a valid session', async () => {
    db.__docs().push({
      _id: 'a1',
      userId: 'user-a',
      content: 'Mine',
      type: 'daily_dump',
      createdAt: new Date().toISOString(),
    });

    const read = await dumpStatus(
      sessionRequest('http://localhost/api/daily-dumps/today?userId=user-a', 'user-b'),
    );
    expect(read.status).toBe(403);

    const write = await saveStatusDump(
      sessionRequest('http://localhost/api/daily-dumps/today', 'user-b', {
        method: 'POST',
        body: { userId: 'user-a', content: 'Injected' },
      }),
    );
    expect(write.status).toBe(403);
    expect(db.__docs()).toHaveLength(1);
  });

  it('returns status and writes for the signed-in account only', async () => {
    db.__docs().push({
      _id: 'a1',
      userId: 'user-a',
      content: 'Mine',
      type: 'daily_dump',
      createdAt: new Date().toISOString(),
    });

    const read = await dumpStatus(
      sessionRequest('http://localhost/api/daily-dumps/today?userId=user-a', 'user-a'),
    );
    expect(read.status).toBe(200);
    expect(await read.json()).toEqual({ hasDumped: true });

    const write = await saveStatusDump(
      sessionRequest('http://localhost/api/daily-dumps/today', 'user-a', {
        method: 'POST',
        body: { content: 'Today note' },
      }),
    );
    expect(write.status).toBe(200);
    expect(db.__docs()).toEqual(
      expect.arrayContaining([expect.objectContaining({ userId: 'user-a', content: 'Today note' })]),
    );
  });
});
