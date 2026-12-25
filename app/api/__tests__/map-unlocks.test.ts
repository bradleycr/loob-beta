import { NextRequest } from 'next/server';
import { GET, POST } from '../map/unlocks/route';
import { getSessionCookie } from '@/lib/auth';
import { getCollection } from '@/lib/astradb';

jest.mock('@/lib/auth', () => ({ getSessionCookie: jest.fn() }));
jest.mock('@/lib/astradb', () => ({ getCollection: jest.fn() }));

const mockSession = getSessionCookie as jest.Mock;
const mockGetCollection = getCollection as jest.Mock;

const signedIn = {
  userId: 'user-a',
  pseudonym: 'Ada',
  email: 'ada@example.com',
  isAnonymous: false,
  hasChosenCompanion: true,
  discoveredCompanions: [],
  connectedLoobricates: [],
};

function post(body: any) {
  return new NextRequest('http://localhost/api/map/unlocks', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/map/unlocks', () => {
  let user: any;
  let updateOne: jest.Mock;

  beforeEach(() => {
    mockSession.mockReset();
    mockSession.mockResolvedValue(signedIn);
    user = { _id: 'user-a', dataType: 'userAccount', unlockedLoobricates: ['loob-1'] };
    updateOne = jest.fn().mockResolvedValue({ matchedCount: 1 });
    mockGetCollection.mockReset();
    mockGetCollection.mockResolvedValue({
      findOne: jest.fn().mockImplementation(async () => user),
      updateOne,
    });
  });

  it('returns the account unlocks for a signed-in user', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ unlocked: ['loob-1'] });
  });

  it('cleans junk and duplicates out of the stored list', async () => {
    user.unlockedLoobricates = ['loob-1', 'loob-1', '  ', 7, 'x'.repeat(130), 'loob-2'];
    const res = await GET();
    expect(await res.json()).toEqual({ unlocked: ['loob-1', 'loob-2'] });
  });

  it('gives signed-out visitors an empty list rather than an error', async () => {
    mockSession.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ unlocked: [] });
    expect(mockGetCollection).not.toHaveBeenCalled();
  });

  it('rejects a signed-out unlock with 401', async () => {
    mockSession.mockResolvedValue(null);
    const res = await POST(post({ loobricateId: 'loob-2' }));
    expect(res.status).toBe(401);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('rejects an anonymous unlock with 401', async () => {
    mockSession.mockResolvedValue({ ...signedIn, isAnonymous: true, userId: 'anon-1' });
    const res = await POST(post({ loobricateId: 'loob-2' }));
    expect(res.status).toBe(401);
  });

  it('adds one unlock to the account without touching anything else', async () => {
    const res = await POST(post({ loobricateId: 'loob-2' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ unlocked: ['loob-1', 'loob-2'] });
    expect(updateOne).toHaveBeenCalledTimes(1);
    const [filter, update] = updateOne.mock.calls[0];
    expect(filter).toEqual({ _id: 'user-a', dataType: 'userAccount' });
    expect(update.$set.unlockedLoobricates).toEqual(['loob-1', 'loob-2']);
    // Unlocking is a game layer: it never writes membership or join policy.
    expect(Object.keys(update.$set).sort()).toEqual(['unlockedLoobricates', 'updatedAt']);
  });

  it('is idempotent when the id is already unlocked', async () => {
    const res = await POST(post({ loobricateId: 'loob-1' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ unlocked: ['loob-1'] });
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('requires a valid loobricateId', async () => {
    expect((await POST(post({}))).status).toBe(400);
    expect((await POST(post({ loobricateId: '   ' }))).status).toBe(400);
    expect((await POST(post({ loobricateId: 'x'.repeat(121) }))).status).toBe(400);
  });

  it('returns 404 when the account document is missing', async () => {
    user = null;
    const res = await POST(post({ loobricateId: 'loob-2' }));
    expect(res.status).toBe(404);
  });
});
