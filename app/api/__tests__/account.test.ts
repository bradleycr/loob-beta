import { NextRequest } from 'next/server';
import { PATCH } from '../account/route';
import { createSessionToken, SESSION_COOKIE_NAME } from '../../../lib/sessionToken';
import { DEFAULT_AVATAR } from '../../../lib/avatar';

process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';

const docs: any[] = [];
const updateOne = jest.fn(async (query: any, update: any) => {
  const doc = docs.find(
    (d) => d._id === query._id && d.dataType === query.dataType,
  );
  if (!doc) return { matchedCount: 0, modifiedCount: 0 };
  Object.assign(doc, update.$set || {});
  return { matchedCount: 1, modifiedCount: 1 };
});
const collection = {
  findOne: jest.fn(async (query: any) => {
    return (
      docs.find((doc) =>
        Object.entries(query).every(([key, value]) => doc[key] === value),
      ) || null
    );
  }),
  updateOne,
};
const mockCookieStore: {
  value: string | undefined;
  get: jest.Mock;
  set: jest.Mock;
  delete: jest.Mock;
} = {
  value: undefined,
  get: jest.fn(),
  set: jest.fn(),
  delete: jest.fn(),
};
mockCookieStore.get.mockImplementation(() =>
  mockCookieStore.value ? { value: mockCookieStore.value } : undefined,
);
mockCookieStore.set.mockImplementation((_name: string, value: string) => {
  mockCookieStore.value = value;
});

jest.mock('next/headers', () => ({
  cookies: async () => mockCookieStore,
}));

jest.mock('../../../lib/astradb', () => ({
  astraDb: { collection: async () => collection },
}));

jest.mock('../../../lib/db/index', () => ({
  getDb: () => ({ collection: async () => collection }),
}));

function cookieFor(userId: string) {
  return createSessionToken({
    userId,
    pseudonym: 'ada',
    email: 'ada@example.com',
    isAnonymous: false,
    hasChosenCompanion: true,
    discoveredCompanions: [],
    connectedLoobricates: [],
  } as any);
}

function patchRequest(body: any) {
  return new NextRequest('http://localhost/api/account', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/account profile updates', () => {
  beforeEach(() => {
    docs.length = 0;
    docs.push(
      {
        _id: 'user-a',
        dataType: 'userAccount',
        pseudonym: 'ada',
        displayPseudonym: 'Ada',
        email: 'ada@example.com',
        avatar: { ...DEFAULT_AVATAR },
      },
      {
        _id: 'user-b',
        dataType: 'userAccount',
        pseudonym: 'taken',
        displayPseudonym: 'Taken',
        email: 'other@example.com',
      },
    );
    mockCookieStore.value = cookieFor('user-a');
    mockCookieStore.set.mockClear();
    updateOne.mockClear();
  });

  it('rejects callers who are not signed in', async () => {
    mockCookieStore.value = undefined;
    const res = await PATCH(patchRequest({ displayName: 'New Name' }));
    expect(res.status).toBe(401);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('validates that a display name is present and within the length limit', async () => {
    const empty = await PATCH(patchRequest({ displayName: '   ' }));
    expect(empty.status).toBe(400);
    expect((await empty.json()).code).toBe('missing_fields');

    const tooLong = await PATCH(patchRequest({ displayName: 'x'.repeat(33) }));
    expect(tooLong.status).toBe(400);
    expect((await tooLong.json()).code).toBe('invalid_pseudonym');

    const missing = await PATCH(patchRequest({}));
    expect(missing.status).toBe(400);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('rejects a display name that clashes with another account regardless of case', async () => {
    const res = await PATCH(patchRequest({ displayName: 'TAKEN' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'duplicate_pseudonym' });
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('updates only displayPseudonym and refreshes the session cookie', async () => {
    const res = await PATCH(patchRequest({ displayName: '  Ada Lovelace  ' }));
    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload.user.pseudonym).toBe('Ada Lovelace');
    expect(docs[0].displayPseudonym).toBe('Ada Lovelace');
    expect(docs[0].pseudonym).toBe('ada');
    expect(mockCookieStore.set).toHaveBeenCalledWith(
      SESSION_COOKIE_NAME,
      expect.any(String),
      expect.objectContaining({ httpOnly: true }),
    );
  });

  it('drops unknown avatar fields and falls back to safe defaults', async () => {
    const res = await PATCH(
      patchRequest({
        avatar: {
          skin: 'porcelain',
          hair: 'bob',
          hairColor: 'copper',
          top: 'teal',
          bottom: 'denim',
          accessory: 'cap',
          injected: 'nope',
        },
      }),
    );
    expect(res.status).toBe(200);
    expect(docs[0].avatar).toEqual({
      skin: 'porcelain',
      hair: 'bob',
      hairColor: 'copper',
      top: 'teal',
      bottom: 'denim',
      accessory: 'cap',
    });
    expect(docs[0].avatar).not.toHaveProperty('injected');
  });

  it('stores a normalised companion look and drops unknown ids', async () => {
    const res = await PATCH(
      patchRequest({
        companionLooks: {
          ash: { color: 'ember', hat: 'party', injected: true },
          scout: { color: 'neon', hat: 'sombrero' },
        },
      }),
    );
    expect(res.status).toBe(200);
    expect(docs[0].companionLooks).toEqual({
      ash: { color: 'ember', hat: 'party' },
      scout: { color: 'natural', hat: 'none' },
    });
  });
});
