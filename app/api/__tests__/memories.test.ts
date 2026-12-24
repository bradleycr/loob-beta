import { NextRequest } from 'next/server';
import { randomUUID } from 'crypto';
import { GET, POST, DELETE } from '../memories/route';

// The route mints ids with Web Crypto; jsdom's implementation omits randomUUID.
process.env.LOOB_MEMORY_INGEST_KEY = 'test-service-key';
const AUTH = { authorization: 'Bearer test-service-key' };
const authed = (url: string, init: any = {}) =>
  new NextRequest(url, { ...init, headers: { ...(init.headers || {}), ...AUTH } });

if (typeof globalThis.crypto.randomUUID !== 'function') {
  Object.defineProperty(globalThis.crypto, 'randomUUID', { value: randomUUID, configurable: true });
}

jest.mock('@/lib/astradb', () => {
  let docs: any[] = [];

  const getPath = (doc: any, path: string) =>
    path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), doc);

  const matches = (doc: any, query: any): boolean => {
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
    deleteOne: async (query: any) => {
      const index = docs.findIndex((doc) => matches(doc, query));
      if (index === -1) return { deletedCount: 0 };
      docs.splice(index, 1);
      return { deletedCount: 1 };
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

function seed(doc: any) {
  db.__docs().push(doc);
}

describe('/api/memories', () => {
  beforeEach(() => {
    db.__reset();
  });

  describe('GET', () => {
    it('requires a userId', async () => {
      const res = await GET(authed('http://localhost/api/memories'));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'User ID is required' });
    });

    it('normalizes sources and returns memories newest first', async () => {
      seed({
        _id: 'a1',
        userId: 'user-a',
        content: 'Morning plan for the workshop',
        type: 'daily_dump',
        createdAt: '2026-12-20T08:00:00.000Z',
        pseudonym: 'Ada',
        metadata: { source: 'loob' },
        $vector: [0.1, 0.2],
      });
      seed({
        _id: 'a2',
        userId: 'user-a',
        content: 'Voice note about repairs',
        type: 'omi_memory',
        createdAt: '2026-12-21T09:00:00.000Z',
        metadata: { source: 'omi' },
      });

      const res = await GET(authed('http://localhost/api/memories?userId=user-a&limit=10'));
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data).toHaveLength(2);
      expect(data[0]).toMatchObject({
        id: 'a2',
        content: 'Voice note about repairs',
        metadata: { source: 'omi', hasEmbedding: false },
      });
      expect(data[1]).toMatchObject({
        id: 'a1',
        content: 'Morning plan for the workshop',
        pseudonym: 'Ada',
        metadata: { source: 'loob', hasEmbedding: true },
      });
    });
  });

  describe('POST', () => {
    it('validates required fields', async () => {
      const noUser = await POST(
        authed('http://localhost/api/memories', {
          method: 'POST',
          body: JSON.stringify({ content: 'hello' }),
        }),
      );
      expect(noUser.status).toBe(400);
      expect(await noUser.json()).toEqual({ error: 'Missing required field: userId' });

      const noContent = await POST(
        authed('http://localhost/api/memories', {
          method: 'POST',
          body: JSON.stringify({ userId: 'user-a', content: '   ' }),
        }),
      );
      expect(noContent.status).toBe(400);
      expect(await noContent.json()).toEqual({ error: 'Missing required field: content' });
      expect(db.__docs()).toHaveLength(0);
    });

    it('saves a trimmed loob memory with defaults', async () => {
      const res = await POST(
        authed('http://localhost/api/memories', {
          method: 'POST',
          body: JSON.stringify({
            userId: 'user-a',
            content: '  I’m planning a workshop.  ',
            pseudonym: 'Ada',
            metadata: { mood: 'hopeful' },
          }),
        }),
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({ success: true });
      expect(typeof body.id).toBe('string');

      const [doc] = db.__docs();
      expect(doc).toMatchObject({
        _id: body.id,
        userId: 'user-a',
        sessionId: 'user-a',
        role: 'user',
        content: 'I’m planning a workshop.',
        type: 'memory',
        pseudonym: 'Ada',
        metadata: { source: 'loob', version: '1.0', hasEmbedding: false, mood: 'hopeful' },
      });
      expect(doc).not.toHaveProperty('$vector');
    });

    it('returns the existing memory instead of creating a duplicate', async () => {
      seed({
        _id: 'existing-1',
        userId: 'user-a',
        content: 'I’m planning a workshop.',
        type: 'daily_dump',
        createdAt: new Date().toISOString(),
      });

      const res = await POST(
        authed('http://localhost/api/memories', {
          method: 'POST',
          body: JSON.stringify({ userId: 'user-a', content: 'I’m planning a workshop.' }),
        }),
      );
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ id: 'existing-1', duplicate: true });
      expect(db.__docs()).toHaveLength(1);
    });
  });

  describe('DELETE', () => {
    it('requires both id and userId', async () => {
      const missingId = await DELETE(authed('http://localhost/api/memories?userId=user-a'));
      expect(missingId.status).toBe(400);
      expect(await missingId.json()).toEqual({ error: 'Memory id and userId are required' });

      const missingUser = await DELETE(authed('http://localhost/api/memories?id=a1'));
      expect(missingUser.status).toBe(400);
    });

    it('cannot delete another user’s memory', async () => {
      seed({ _id: 'a1', userId: 'user-a', content: 'Mine', type: 'daily_dump' });

      const res = await DELETE(authed('http://localhost/api/memories?id=a1&userId=user-b'));
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'Memory not found' });
      expect(db.__docs()).toHaveLength(1);
    });

    it('deletes the owner’s memory and reports success', async () => {
      seed({ _id: 'a1', userId: 'user-a', content: 'Mine', type: 'daily_dump' });
      seed({ _id: 'b1', userId: 'user-b', content: 'Theirs', type: 'daily_dump' });

      const res = await DELETE(authed('http://localhost/api/memories?id=a1&userId=user-a'));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ success: true, id: 'a1' });
      expect(db.__docs().map((d) => d._id)).toEqual(['b1']);

      const again = await DELETE(authed('http://localhost/api/memories?id=a1&userId=user-a'));
      expect(again.status).toBe(404);
      expect(await again.json()).toEqual({ error: 'Memory not found' });
    });
  });
});
