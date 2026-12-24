import { NextRequest } from 'next/server';
import { POST } from '../memories/query/route';

const findMock = jest.fn();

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
});
