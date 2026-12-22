import { POST, GET } from '../telegram/link-code/route';
import { linkTelegramAccount, consumeTelegramLinkCode } from '@/lib/telegramLink';
import { NextRequest } from 'next/server';

jest.mock('@/lib/auth', () => ({
  getSessionCookie: jest.fn(async () => null),
}));

// In-memory stand-in for the collection API used by lib/telegramLink.ts.
jest.mock('@/lib/astradb', () => {
  const collections: Record<string, any[]> = {};
  let counter = 0;

  const matches = (doc: any, query: any) =>
    Object.entries(query).every(([key, value]) => doc[key] === value);

  const applyUpdate = (doc: any, update: any) => {
    if (update.$set) Object.assign(doc, update.$set);
    if (update.$unset) {
      for (const key of Object.keys(update.$unset)) delete doc[key];
    }
  };

  const getCollection = async (name: string) => {
    const docs = (collections[name] ||= []);
    return {
      findOne: async (query: any) => docs.find((d) => matches(d, query)) || null,
      find: (query: any) => ({
        toArray: async () => docs.filter((d) => matches(d, query)),
      }),
      insertOne: async (doc: any) => {
        docs.push({ _id: `doc-${++counter}`, ...doc });
        return { insertedId: `doc-${counter}` };
      },
      updateOne: async (query: any, update: any) => {
        const doc = docs.find((d) => matches(d, query));
        if (!doc) return { matchedCount: 0, modifiedCount: 0 };
        applyUpdate(doc, update);
        return { matchedCount: 1, modifiedCount: 1 };
      },
      deleteMany: async (query: any) => {
        const before = docs.length;
        const remaining = docs.filter((d) => !matches(d, query));
        docs.splice(0, docs.length, ...remaining);
        return { deletedCount: before - remaining.length };
      },
      __docs: docs,
    };
  };

  return {
    getCollection,
    __reset: () => {
      for (const key of Object.keys(collections)) delete collections[key];
    },
    __collection: (name: string) => collections[name] || [],
  };
});

const dbMock = jest.requireMock('@/lib/astradb') as {
  __reset: () => void;
  __collection: (name: string) => any[];
};

// Seed the users collection directly through the mocked module.
async function seedUser(id: string, extra: Record<string, unknown> = {}) {
  const { getCollection } = jest.requireMock('@/lib/astradb');
  const users = await getCollection('usersandloobricates');
  await users.insertOne({ _id: id, dataType: 'userAccount', ...extra });
}

describe('Telegram Link Code API', () => {
  beforeEach(() => {
    dbMock.__reset();
  });

  describe('POST /api/telegram/link-code', () => {
    it('should return 400 if userId is missing', async () => {
      const request = new NextRequest('http://localhost/api/telegram/link-code', {
        method: 'POST',
        body: JSON.stringify({}),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.message).toBe('User ID is required');
    });

    it('should return 404 if user is not found', async () => {
      const request = new NextRequest('http://localhost/api/telegram/link-code', {
        method: 'POST',
        body: JSON.stringify({ userId: 'non-existent-user' }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.success).toBe(false);
      expect(data.message).toBe('User not found');
    });

    it('should generate a code if user exists', async () => {
      await seedUser('test-user');

      const request = new NextRequest('http://localhost/api/telegram/link-code', {
        method: 'POST',
        body: JSON.stringify({ userId: 'test-user' }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.code).toMatch(/^[A-Z0-9]{6}$/);
      expect(data.expiresAt).toBeDefined();
      expect(data.userId).toBe('test-user');
    });

    it('stores the code in the shared telegramLinkCodes collection and revokes earlier codes', async () => {
      await seedUser('test-user');

      const first = await (
        await POST(
          new NextRequest('http://localhost/api/telegram/link-code', {
            method: 'POST',
            body: JSON.stringify({ userId: 'test-user' }),
          })
        )
      ).json();
      const second = await (
        await POST(
          new NextRequest('http://localhost/api/telegram/link-code', {
            method: 'POST',
            body: JSON.stringify({ userId: 'test-user' }),
          })
        )
      ).json();

      const docs = dbMock.__collection('telegramLinkCodes');
      expect(docs).toHaveLength(2);
      // First code is revoked, only the most recent code is usable.
      const firstDoc = docs.find((d) => d.code === first.code);
      expect(firstDoc.used).toBe(true);
      const secondDoc = docs.find((d) => d.code === second.code);
      expect(secondDoc.used).toBe(false);
    });
  });

  describe('GET /api/telegram/link-code', () => {
    it('should return 400 if code is missing', async () => {
      const request = new NextRequest('http://localhost/api/telegram/link-code');

      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Code is required');
    });

    it('should return 404 if code is invalid', async () => {
      const request = new NextRequest('http://localhost/api/telegram/link-code?code=invalid-code');

      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Invalid or expired code');
    });

    it('should return 410 if code has expired', async () => {
      await seedUser('test-user');
      const postResponse = await POST(
        new NextRequest('http://localhost/api/telegram/link-code', {
          method: 'POST',
          body: JSON.stringify({ userId: 'test-user' }),
        })
      );
      const postData = await postResponse.json();

      // Force the stored code into the past.
      for (const doc of dbMock.__collection('telegramLinkCodes')) {
        doc.expiresAt = new Date(Date.now() - 1000).toISOString();
      }

      const getRequest = new NextRequest(`http://localhost/api/telegram/link-code?code=${postData.code}`);
      const response = await GET(getRequest);
      const data = await response.json();

      expect(response.status).toBe(410);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Code has expired');
    });

    it('should return user ID if code is valid, and code cannot be reused', async () => {
      await seedUser('test-user');
      const postResponse = await POST(
        new NextRequest('http://localhost/api/telegram/link-code', {
          method: 'POST',
          body: JSON.stringify({ userId: 'test-user' }),
        })
      );
      const postData = await postResponse.json();

      const getRequest = new NextRequest(`http://localhost/api/telegram/link-code?code=${postData.code}`);
      const response = await GET(getRequest);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.userId).toBe('test-user');
      expect(data.message).toBe('Telegram account successfully linked');

      // Second use must fail.
      const replay = await GET(
        new NextRequest(`http://localhost/api/telegram/link-code?code=${postData.code}`)
      );
      expect(replay.status).toBe(404);
    });
  });

  describe('linkTelegramAccount', () => {
    it('attaches the telegram id to the user document keyed by _id', async () => {
      await seedUser('user-abc', { pseudonym: 'Ada' });

      const linked = await linkTelegramAccount('user-abc', 987654321);

      expect(linked).toBe(true);
      const [user] = dbMock.__collection('usersandloobricates');
      expect(user.telegramId).toBe('987654321');
    });

    it('returns false for an unknown user', async () => {
      expect(await linkTelegramAccount('missing-user', 123)).toBe(false);
    });

    it('consumeTelegramLinkCode reports expiry separately from invalid codes', async () => {
      const { getCollection } = jest.requireMock('@/lib/astradb');
      const codes = await getCollection('telegramLinkCodes');
      await codes.insertOne({
        code: 'OLDONE',
        userId: 'user-abc',
        used: false,
        expiresAt: new Date(Date.now() - 1000).toISOString(),
      });

      const result = await consumeTelegramLinkCode('oldone'); // case-insensitive input
      expect(result).toEqual({ status: 'expired' });
      expect((await consumeTelegramLinkCode('NOPE99')))
        .toEqual({ status: 'invalid' });
    });
  });
});
