import { NextRequest } from 'next/server';
import { POST as saveCompanions } from '../users/[userId]/companions/route';
import { POST as savePreferences } from '../user-preferences/route';
import { getSessionCookie } from '../../../lib/auth';

jest.mock('../../../lib/auth', () => ({
  getSessionCookie: jest.fn(),
}));
const mockSession = getSessionCookie as jest.Mock;

const docs: any[] = [];
const collection = {
  findOne: jest.fn(async (query: any) =>
    docs.find((doc) =>
      Object.entries(query).every(([key, value]) => doc[key] === value),
    ) || null,
  ),
  updateOne: jest.fn(async (query: any, update: any) => {
    const doc = docs.find((d) =>
      Object.entries(query).every(([key, value]) => d[key] === value),
    );
    if (!doc) return { matchedCount: 0, modifiedCount: 0 };
    Object.assign(doc, update.$set || {});
    return { matchedCount: 1, modifiedCount: 1 };
  }),
};

jest.mock('../../../lib/astradb', () => ({
  getCollection: jest.fn(async () => collection),
}));
jest.mock('../../../lib/db/index', () => ({
  getDb: () => ({ collection: async () => collection }),
}));

const sessionA = {
  userId: 'user-a',
  pseudonym: 'Ada',
  email: 'ada@example.com',
  isAnonymous: false,
  hasChosenCompanion: false,
  activeCompanion: null,
  discoveredCompanions: [],
  connectedLoobricates: [],
};

function post(url: string, body: any) {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('companion and preference saves are account-scoped', () => {
  beforeEach(() => {
    docs.length = 0;
    docs.push(
      {
        _id: 'user-a',
        dataType: 'userAccount',
        pseudonym: 'ada',
        displayPseudonym: 'Ada',
        email: 'ada@example.com',
        activeCompanion: { id: 'scout' },
        discoveredCompanions: ['scout'],
        hasChosenCompanion: true,
        preferences: { theme: 'dark' },
      },
      {
        _id: 'user-b',
        dataType: 'userAccount',
        pseudonym: 'bob',
        displayPseudonym: 'Bob',
        email: 'bob@example.com',
        activeCompanion: { id: 'logis' },
        discoveredCompanions: ['logis'],
        hasChosenCompanion: true,
      },
    );
    collection.findOne.mockClear();
    collection.updateOne.mockClear();
    mockSession.mockReset();
    mockSession.mockResolvedValue(sessionA);
  });

  it('rejects anonymous companion writes', async () => {
    mockSession.mockResolvedValue(null);
    const res = await saveCompanions(
      post('http://localhost/api/users/user-a/companions', {
        activeCompanion: { id: 'harmoni' },
        discoveredCompanions: ['scout', 'harmoni'],
        hasChosenCompanion: true,
      }),
      { params: { userId: 'user-a' } } as any,
    );
    expect(res.status).toBe(401);
    expect(collection.updateOne).not.toHaveBeenCalled();
  });

  it('refuses companion writes on another account', async () => {
    const res = await saveCompanions(
      post('http://localhost/api/users/user-b/companions', {
        activeCompanion: { id: 'harmoni' },
        discoveredCompanions: ['harmoni'],
        hasChosenCompanion: true,
      }),
      { params: { userId: 'user-b' } } as any,
    );
    expect(res.status).toBe(403);
    expect(collection.updateOne).not.toHaveBeenCalled();
    expect(docs.find((d) => d._id === 'user-b').activeCompanion).toEqual({ id: 'logis' });
  });

  it('saves companion state for its owner', async () => {
    const res = await saveCompanions(
      post('http://localhost/api/users/user-a/companions', {
        activeCompanion: { id: 'harmoni' },
        discoveredCompanions: ['scout', 'harmoni'],
        hasChosenCompanion: true,
      }),
      { params: { userId: 'user-a' } } as any,
    );
    expect(res.status).toBe(200);
    expect(docs.find((d) => d._id === 'user-a').activeCompanion).toEqual({ id: 'harmoni' });
    expect((await res.json()).user.activeCompanion).toEqual({ id: 'harmoni' });
  });

  it('rejects anonymous preference writes', async () => {
    mockSession.mockResolvedValue(null);
    const res = await savePreferences(
      post('http://localhost/api/user-preferences', {
        userId: 'user-a',
        preferences: { theme: 'light' },
      }),
    );
    expect(res.status).toBe(401);
    expect(collection.updateOne).not.toHaveBeenCalled();
  });

  it('refuses preference writes on another account', async () => {
    const res = await savePreferences(
      post('http://localhost/api/user-preferences', {
        userId: 'user-b',
        preferences: { theme: 'light' },
      }),
    );
    expect(res.status).toBe(403);
    expect(collection.updateOne).not.toHaveBeenCalled();
  });

  it('stores preferences under the preferences object without touching account fields', async () => {
    const res = await savePreferences(
      post('http://localhost/api/user-preferences', {
        userId: 'user-a',
        preferences: {
          theme: 'light',
          density: 'compact',
          email: 'evil@example.com',
          activeCompanion: 'harmoni',
        },
      }),
    );

    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload.user.preferences).toEqual({
      theme: 'light',
      density: 'compact',
      email: 'evil@example.com',
    });
    expect(payload.user.activeCompanion).toEqual({ id: 'harmoni' });

    const doc = docs.find((d) => d._id === 'user-a');
    expect(doc.preferences).toEqual({
      theme: 'light',
      density: 'compact',
      email: 'evil@example.com',
    });
    expect(doc.email).toBe('ada@example.com');
    expect(doc.pseudonym).toBe('ada');
    expect(doc.hasChosenCompanion).toBe(true);
  });
});
