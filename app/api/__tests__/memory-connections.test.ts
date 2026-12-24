import { NextRequest } from 'next/server';
import { GET } from '../memories/connections/route';
import { createSessionToken, SESSION_COOKIE_NAME } from '../../../lib/sessionToken';

process.env.LOOB_MEMORY_INGEST_KEY = 'test-service-key';
const AUTH = { authorization: 'Bearer test-service-key' };
const authed = (url: string, init: any = {}) =>
  new NextRequest(url, { ...init, headers: { ...(init.headers || {}), ...AUTH } });

const findMock = jest.fn();

jest.mock('@/lib/astradb', () => ({
  astraDb: {
    collection: jest.fn(async () => ({
      find: (...args: any[]) => findMock(...args),
    })),
  },
}));

function serveDocs(docs: any[]) {
  findMock.mockReturnValue({ toArray: async () => docs });
}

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

const USER = 'user-a';

const workshop = {
  _id: 'm1',
  userId: USER,
  content: 'Community workshop repairing bicycles on Saturday with neighbours',
  type: 'daily_dump',
  createdAt: '2026-12-20T10:00:00.000Z',
  metadata: { source: 'loob' },
};
const bicycles = {
  _id: 'm2',
  userId: USER,
  content: 'Bicycle repair workshop in the courtyard, bring broken bicycles',
  type: 'omi_memory',
  createdAt: '2026-12-21T10:00:00.000Z',
  metadata: { source: 'omi' },
};
const gardening = {
  _id: 'm3',
  userId: USER,
  content: 'Tomatoes and herbs for the balcony garden',
  type: 'memory',
  createdAt: '2026-12-19T10:00:00.000Z',
  metadata: { source: 'loob' },
};

describe('/api/memories/connections', () => {
  beforeEach(() => {
    findMock.mockReset();
  });

  it('rejects unauthenticated and cross-account graph requests without querying the database', async () => {
    const unauthenticated = await GET(
      new NextRequest(`http://localhost/api/memories/connections?userId=${USER}`),
    );
    expect(unauthenticated.status).toBe(401);

    const crossAccount = await GET(
      new NextRequest(`http://localhost/api/memories/connections?userId=${USER}`, {
        headers: { cookie: sessionCookie('user-b') },
      }),
    );
    expect(crossAccount.status).toBe(403);
    expect(findMock).not.toHaveBeenCalled();

    serveDocs([]);
    const owner = await GET(
      new NextRequest(`http://localhost/api/memories/connections?userId=${USER}`, {
        headers: { cookie: sessionCookie(USER) },
      }),
    );
    expect(owner.status).toBe(200);
    expect(findMock).toHaveBeenCalledTimes(1);
  });

  it('requires a userId and scopes the query to that user', async () => {
    const res = await GET(authed('http://localhost/api/memories/connections'));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Missing required query parameter: userId' });
    expect(findMock).not.toHaveBeenCalled();

    serveDocs([]);
    const ok = await GET(authed(`http://localhost/api/memories/connections?userId=${USER}`));
    expect(ok.status).toBe(200);
    expect(findMock).toHaveBeenCalledWith(
      expect.objectContaining({
        $or: expect.arrayContaining([{ userId: USER }]),
      }),
      { limit: 200 },
    );
  });

  it('returns an empty graph when the user has no memories', async () => {
    serveDocs([]);
    const res = await GET(authed(`http://localhost/api/memories/connections?userId=${USER}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ nodes: [], links: [] });
  });

  it('filters malformed records out of the graph', async () => {
    serveDocs([
      workshop,
      { _id: 'blank', userId: USER, content: '   ', type: 'memory' },
      { _id: '', userId: USER, content: 'missing id', type: 'memory' },
      { _id: 'no-content', userId: USER, type: 'memory' },
    ]);

    const res = await GET(authed(`http://localhost/api/memories/connections?userId=${USER}`));
    const data = await res.json();
    expect(data.nodes.map((n: any) => n.id)).toEqual(['m1']);
    expect(data.links).toEqual([]);
  });

  it('builds a focused graph around one memory using meaningful shared words only', async () => {
    serveDocs([workshop, bicycles, gardening]);

    const res = await GET(
      authed(`http://localhost/api/memories/connections?userId=${USER}&memoryId=m1`),
    );
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.nodes.map((n: any) => n.id)).toEqual(['m1', 'm2']);
    expect(data.nodes[0]).toMatchObject({ id: 'm1', source: 'loob', val: 8, type: 'memory' });
    expect(data.nodes[1]).toMatchObject({ id: 'm2', source: 'omi', val: 4, type: 'memory' });

    expect(data.links).toHaveLength(1);
    expect(data.links[0]).toMatchObject({ source: 'm1', target: 'm2' });
    expect(data.links[0].weight).toBeGreaterThanOrEqual(2);
    expect(data.links[0].label).toContain('workshop');
    expect(data.links[0].label).toContain('bicycles');
    expect(data.links[0].label).not.toMatch(/\b(the|with|and|on)\b/);
  });

  it('returns an empty graph when the focused memory is not the user’s', async () => {
    serveDocs([workshop, bicycles]);

    const res = await GET(
      authed(`http://localhost/api/memories/connections?userId=${USER}&memoryId=missing`),
    );
    expect(await res.json()).toEqual({ nodes: [], links: [] });
  });

  it('builds the whole-user graph with one edge per related pair and no self-links', async () => {
    serveDocs([workshop, bicycles, gardening]);

    const res = await GET(authed(`http://localhost/api/memories/connections?userId=${USER}`));
    const data = await res.json();

    expect(data.nodes.map((n: any) => n.id).sort()).toEqual(['m1', 'm2', 'm3']);
    expect(data.links).toHaveLength(1);
    expect(new Set([data.links[0].source, data.links[0].target])).toEqual(new Set(['m1', 'm2']));
    expect(data.nodes.find((n: any) => n.id === 'm2')).toMatchObject({ source: 'omi' });
    expect(data.nodes.find((n: any) => n.id === 'm3')).toMatchObject({ source: 'loob' });
  });

  it('caps a focused graph at 60 nodes', async () => {
    const docs = [
      workshop,
      ...Array.from({ length: 70 }, (_, i) => ({
        _id: `extra-${i}`,
        userId: USER,
        content: `Workshop bicycles note number ${i}`,
        type: 'memory',
        createdAt: `2026-12-01T10:${String(i % 60).padStart(2, '0')}:00.000Z`,
      })),
    ];
    serveDocs(docs);

    const res = await GET(
      authed(`http://localhost/api/memories/connections?userId=${USER}&memoryId=m1`),
    );
    const data = await res.json();
    expect(data.nodes).toHaveLength(60);
    expect(data.links.length).toBe(59);
  });

  it('returns a 500 with the error message when the query fails', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    findMock.mockImplementation(() => {
      throw new Error('DB down');
    });

    const res = await GET(authed(`http://localhost/api/memories/connections?userId=${USER}`));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to load memory connections', message: 'DB down' });
    errorSpy.mockRestore();
  });
});
