import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { GET, POST, DELETE } from '../account/memory-tokens/route';
import { createSessionToken, SESSION_COOKIE_NAME } from '../../../lib/sessionToken';

const docs: any[] = [];

function matches(doc: any, query: Record<string, any>) {
  return Object.entries(query).every(([key, value]) => doc[key] === value);
}

const collection = {
  findOne: jest.fn(async (query: Record<string, any>) => docs.find((d) => matches(d, query)) || null),
  find: jest.fn((query: Record<string, any>, opts?: { limit?: number }) => ({
    toArray: async () => {
      const hits = docs.filter((d) => matches(d, query));
      return typeof opts?.limit === 'number' ? hits.slice(0, opts.limit) : hits;
    },
  })),
  insertOne: jest.fn(async (doc: any) => {
    docs.push(doc);
    return { insertedId: doc._id };
  }),
  deleteOne: jest.fn(async (query: Record<string, any>) => {
    const index = docs.findIndex((d) => matches(d, query));
    if (index === -1) return { deletedCount: 0 };
    docs.splice(index, 1);
    return { deletedCount: 1 };
  }),
};

jest.mock('@/lib/db/index', () => ({
  getDb: () => ({ collection: async () => collection }),
}));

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

function makeRequest(method: string, cookie: string, body?: any, id?: string) {
  const url =
    method === 'DELETE'
      ? `http://localhost/api/account/memory-tokens?id=${encodeURIComponent(id || '')}`
      : 'http://localhost/api/account/memory-tokens';
  return new NextRequest(url, {
    method,
    headers: { cookie, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe('account memory token API', () => {
  beforeEach(() => {
    docs.length = 0;
    docs.push({ _id: 'user-a', dataType: 'userAccount' });
    jest.clearAllMocks();
  });

  it('rejects callers without a signed-in account', async () => {
    const res = await GET(new NextRequest('http://localhost/api/account/memory-tokens'));
    expect(res.status).toBe(401);
  });

  it('mints a token once, lists only metadata, and lets the owner revoke it', async () => {
    const cookie = sessionCookie('user-a');

    const created = await POST(makeRequest('POST', cookie, { label: 'Claude Code' }));
    expect(created.status).toBe(201);
    const payload = await created.json();
    expect(payload.token).toMatch(/^loob_mem_/);
    expect(payload.tokenInfo).toMatchObject({ label: 'Claude Code' });
    expect(payload.tokenInfo.id).toMatch(/^mtok_/);

    const stored = docs.find((doc) => doc._id === payload.tokenInfo.id);
    expect(stored).toBeDefined();
    expect(stored).not.toHaveProperty('token');
    expect(stored.hash).toBe(crypto.createHash('sha256').update(payload.token).digest('hex'));
    expect(JSON.stringify(stored)).not.toContain(payload.token);

    const listed = await GET(makeRequest('GET', cookie));
    expect(listed.status).toBe(200);
    const listPayload = await listed.json();
    expect(listPayload.tokens).toHaveLength(1);
    expect(listPayload.tokens[0]).not.toHaveProperty('hash');
    expect(listPayload.tokens[0]).not.toHaveProperty('token');
    expect(listPayload.tokens[0].prefix).toBe(payload.token.slice(0, 'loob_mem_'.length + 8));

    const revoked = await DELETE(makeRequest('DELETE', cookie, undefined, payload.tokenInfo.id));
    expect(revoked.status).toBe(200);
    expect(await revoked.json()).toEqual({ success: true });

    const after = await (await GET(makeRequest('GET', cookie))).json();
    expect(after.tokens).toEqual([]);
  });

  it('does not let one account revoke another account’s token', async () => {
    const cookie = sessionCookie('user-a');
    const created = await POST(makeRequest('POST', cookie, { label: 'Mine' }));
    const { tokenInfo } = await created.json();
    docs.push({ _id: 'user-b', dataType: 'userAccount' });

    const otherCookie = sessionCookie('user-b');
    const url = `http://localhost/api/account/memory-tokens?id=${encodeURIComponent(tokenInfo.id)}`;
    const res = await DELETE(
      new NextRequest(url, { method: 'DELETE', headers: { cookie: otherCookie } })
    );
    expect(res.status).toBe(404);
    expect(docs.some((d) => d._id === tokenInfo.id)).toBe(true);
  });
});
