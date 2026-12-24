import { NextRequest } from 'next/server';
import { POST as createLoobricateRoute } from '../loobricates/route';
import { PUT as changeMembershipRoute } from '../loobricates/[loobricateId]/members/route';
import { getSessionCookie } from '../../../lib/auth';
import { createLoobricate } from '../../../lib/loobrary/loobricates';
import { changeMembership } from '../../../lib/loobrary/connections';

jest.mock('../../../lib/auth', () => ({
  getSessionCookie: jest.fn(),
}));
jest.mock('../../../lib/db/index', () => ({
  getDb: () => ({ collection: async () => ({ find: () => ({ toArray: async () => [] }) }) }),
}));
jest.mock('../../../lib/loobrary/blob-store', () => ({
  runWithBlobGraph: (fn: () => any) => fn(),
}));
jest.mock('../../../lib/loobrary/loobricates', () => ({
  createLoobricate: jest.fn(),
  ensureLoobricateRowImage: jest.fn(),
}));
jest.mock('../../../lib/loobrary/connections', () => ({
  changeMembership: jest.fn(),
  MembershipError: class extends Error {
    status = 400;
  },
}));

const mockSession = getSessionCookie as jest.Mock;
const mockCreate = createLoobricate as jest.Mock;
const mockChangeMembership = changeMembership as jest.Mock;

const sessionA = {
  userId: 'user-a',
  pseudonym: 'Ada',
  email: 'ada@example.com',
  isAnonymous: false,
  hasChosenCompanion: true,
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

function put(url: string, body: any) {
  return new NextRequest(url, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Loobricate creation and membership are account-scoped', () => {
  beforeEach(() => {
    mockSession.mockReset();
    mockSession.mockResolvedValue(sessionA);
    mockCreate.mockReset();
    mockCreate.mockResolvedValue({
      loobricate: { _id: 'loob-1', name: 'Kiez Werkstatt', ownerId: 'user-a', members: ['user-a'], admins: ['user-a'] },
      community: { id: 'community-1' },
    });
    mockChangeMembership.mockReset();
    mockChangeMembership.mockResolvedValue({
      members: ['user-a'],
      admins: ['user-a'],
      connectedLoobricates: ['loob-1'],
    });
  });

  it('rejects anonymous Loobricate creation', async () => {
    mockSession.mockResolvedValue(null);
    const res = await createLoobricateRoute(
      post('http://localhost/api/loobricates', { name: 'Fake' }),
    );
    expect(res.status).toBe(401);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('forces the owner and pseudonym from the session', async () => {
    const res = await createLoobricateRoute(
      post('http://localhost/api/loobricates', {
        name: 'Kiez Werkstatt',
        createdBy: 'user-b',
        ownerId: 'user-b',
        creatorPseudonym: 'Mallory',
        ownerName: 'Mallory',
      }),
    );
    expect(res.status).toBe(201);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Kiez Werkstatt',
        ownerId: 'user-a',
        creatorPseudonym: 'Ada',
        ownerName: 'Ada',
      }),
    );
  });

  it('rejects anonymous membership changes', async () => {
    mockSession.mockResolvedValue(null);
    const res = await changeMembershipRoute(
      put('http://localhost/api/loobricates/loob-1/members', {
        userId: 'user-a',
        action: 'add',
      }),
      { params: Promise.resolve({ loobricateId: 'loob-1' }) },
    );
    expect(res.status).toBe(401);
    expect(mockChangeMembership).not.toHaveBeenCalled();
  });

  it('refuses membership changes for another user', async () => {
    const res = await changeMembershipRoute(
      put('http://localhost/api/loobricates/loob-1/members', {
        userId: 'user-b',
        action: 'add',
      }),
      { params: Promise.resolve({ loobricateId: 'loob-1' }) },
    );
    expect(res.status).toBe(403);
    expect(mockChangeMembership).not.toHaveBeenCalled();
  });

  it('lets a signed-in user add themselves', async () => {
    const res = await changeMembershipRoute(
      put('http://localhost/api/loobricates/loob-1/members', {
        userId: 'user-a',
        action: 'add',
      }),
      { params: Promise.resolve({ loobricateId: 'loob-1' }) },
    );
    expect(res.status).toBe(200);
    expect(mockChangeMembership).toHaveBeenCalledWith(
      expect.anything(),
      'loob-1',
      { userId: 'user-a', username: undefined },
      'add',
    );
  });
});
