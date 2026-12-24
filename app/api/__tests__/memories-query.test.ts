import { NextRequest } from 'next/server';
import { POST } from '../memories/query/route';
import { createMemoryToken } from '../../../lib/memoryAuth';

const findMock = jest.fn();
const mockUsers: any[] = [];

jest.mock('@/lib/db/index', () => ({
  getDb: () => ({
    collection: async () => ({
      findOne: async (query: Record<string, any>) =>
        mockUsers.find((doc) =>
          Object.entries(query).every(([key, value]) => doc[key] === value),
        ) || null,
    }),
  }),
}));

jest.mock('@/lib/astradb', () => ({
  astraDb: {
    collection: jest.fn(async () => ({
      find: (...args: any[]) => findMock(...args),
    })),
  },
}));

const AUTH = { authorization: 'Bearer test-service-key' };

function query(body: any, headers: Record<string, string> = AUTH) {
  return POST(
    new NextRequest('http://localhost/api/memories/query', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  );
}

describe('POST /api/memories/query', () => {
  beforeEach(() => {
    process.env.LOOB_MEMORY_INGEST_KEY = 'test-service-key';
    findMock.mockReset();
    mockUsers.length = 0;
  });

  it('requires authentication', async () => {
    const res = await query({ userId: 'user-a', query: 'bike' }, {});
    expect(res.status).toBe(401);
    expect(findMock).not.toHaveBeenCalled();
  });

  it('ranks keyword matches, ignores chat turns and falls back to recent notes', async () => {
    findMock.mockReturnValue({
      toArray: async () => [
        {
          _id: 'm-bike',
          userId: 'user-a',
          type: 'memory',
          content: 'Prefers to lend the bicycle trailer on Sundays',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
        {
          _id: 'm-chat',
          userId: 'user-a',
          role: 'assistant',
          content: 'Would you like me to list bicycle accessories?',
          createdAt: '2026-12-23T10:00:00.000Z',
        },
        {
          _id: 'm-recent',
          userId: 'user-a',
          type: 'daily_dump',
          content: 'Picked up tomatoes at the market',
          createdAt: '2026-12-22T10:00:00.000Z',
        },
      ],
    });

    const res = await query({ userId: 'user-a', query: 'bicycle', limit: 5 });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.memories.map((m: any) => m.id)).toEqual(['m-bike']);
    expect(body.memories[0].score).toBeGreaterThan(0);

    const broad = await query({ userId: 'user-a', query: 'bicycle market', limit: 5 });
    const broadBody = await broad.json();
    expect(broadBody.memories.map((m: any) => m.id).sort()).toEqual(['m-bike', 'm-recent']);
  });

  it('binds a personal token to its owner and blocks querying another account', async () => {
    const { token, hash, prefix } = createMemoryToken();
    mockUsers.push(
      { _id: 'user-a', dataType: 'userAccount' },
      { _id: 'tok-1', dataType: 'memoryToken', userId: 'user-a', hash, prefix },
    );
    findMock.mockReturnValue({
      toArray: async () => [
        {
          _id: 'm-bike',
          userId: 'user-a',
          type: 'memory',
          content: 'Prefers to lend the bicycle trailer on Sundays',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    });

    const res = await query({ query: 'bicycle' }, { authorization: 'Bearer ' + token });
    expect(res.status).toBe(200);
    expect((await res.json()).memories.map((m: any) => m.id)).toEqual(['m-bike']);
    expect(findMock).toHaveBeenCalledWith(
      expect.objectContaining({
        $or: expect.arrayContaining([{ userId: 'user-a' }]),
      }),
      { limit: 200 },
    );

    const forbidden = await query(
      { userId: 'user-b', query: 'bicycle' },
      { authorization: 'Bearer ' + token },
    );
    expect(forbidden.status).toBe(403);
  });
});
