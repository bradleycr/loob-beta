import { NextRequest } from 'next/server';
import {
  authenticateMemoryRequest,
  canAccessMemoryUser,
  createMemoryToken,
} from '../memoryAuth';
import { createSessionToken, SESSION_COOKIE_NAME } from '../sessionToken';

const users: any[] = [];
const findOne = jest.fn(async (query: any) => {
  return (
    users.find((doc) =>
      Object.entries(query).every(([key, value]) => doc[key] === value)
    ) || null
  );
});

jest.mock('../db/index', () => ({
  getDb: () => ({
    collection: async () => ({ findOne }),
  }),
}));

function request(headers: Record<string, string> = {}) {
  return new Request('http://localhost/api/memories', { headers });
}

describe('memory API authentication', () => {
  beforeEach(() => {
    users.length = 0;
    findOne.mockClear();
    process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  });

  it('rejects missing credentials', async () => {
    const auth = await authenticateMemoryRequest(request());
    expect(auth).toEqual({ ok: false, status: 401, error: 'Authentication required' });
  });

  it('accepts a valid signed browser session cookie', async () => {
    const cookie = createSessionToken({
      userId: 'user-a',
      pseudonym: 'Ada',
      email: 'ada@example.com',
      isAnonymous: false,
      hasChosenCompanion: true,
      discoveredCompanions: [],
      connectedLoobricates: [],
    } as any);
    const auth = await authenticateMemoryRequest(
      request({ cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(cookie)}` })
    );
    expect(auth).toMatchObject({ ok: true, via: 'session', actorId: 'user-a' });
    expect(canAccessMemoryUser(auth, 'user-a')).toBe(true);
    expect(canAccessMemoryUser(auth, 'user-b')).toBe(false);
  });

  it('accepts a minted external token only for its own account', async () => {
    const { token, hash, prefix } = createMemoryToken();
    users.push(
      { _id: 'user-a', dataType: 'userAccount' },
      { _id: 'tok-1', dataType: 'memoryToken', userId: 'user-a', hash, prefix }
    );

    const auth = await authenticateMemoryRequest(
      request({ authorization: `Bearer ${token}` })
    );
    expect(auth).toMatchObject({ ok: true, via: 'token', actorId: 'user-a', tokenId: 'tok-1' });
    expect(canAccessMemoryUser(auth, 'user-a')).toBe(true);
    expect(canAccessMemoryUser(auth, 'user-b')).toBe(false);
    expect(findOne).toHaveBeenCalledWith(
      expect.objectContaining({ dataType: 'memoryToken', hash })
    );
  });

  it('rejects revoked or unknown tokens', async () => {
    const { token } = createMemoryToken();
    const auth = await authenticateMemoryRequest(
      request({ authorization: `Bearer ${token}` })
    );
    expect(auth).toEqual({ ok: false, status: 401, error: 'Invalid or revoked memory token' });
  });

  it('rejects a token whose account no longer exists', async () => {
    const { token, hash, prefix } = createMemoryToken();
    users.push({ _id: 'tok-1', dataType: 'memoryToken', userId: 'user-a', hash, prefix });
    const auth = await authenticateMemoryRequest(
      request({ authorization: `Bearer ${token}` })
    );
    expect(auth.ok).toBe(false);
  });

  it('grants the shared service key access to any user', async () => {
    process.env.LOOB_MEMORY_INGEST_KEY = 'service-secret';
    try {
      const auth = await authenticateMemoryRequest(
        request({ authorization: 'Bearer service-secret' })
      );
      expect(auth).toEqual({ ok: true, via: 'service', actorId: null });
      expect(canAccessMemoryUser(auth, 'any-user')).toBe(true);
    } finally {
      delete process.env.LOOB_MEMORY_INGEST_KEY;
    }
  });
});
