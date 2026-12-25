// GET /api/loobricates and /api/loobricates/:id must not leak private fields
// to visitors. Signed-out callers get public fields only; a Loobricate's admin
// keeps the full record on the list route, and admins/members keep it on the
// single-place route.
import { GET as listLoobricates } from '../loobricates/route';
import {
  GET as getLoobricate,
  PATCH as patchLoobricate,
  PUT as putLoobricate,
} from '../loobricates/[loobricateId]/route';
import { getSessionCookie } from '../../../lib/auth';
import { ensureCuratedPlacesOnce } from '../../../lib/loobrary/curatedPlaces';
import * as loobricates from '../../../lib/loobrary/loobricates';
import { LoobError } from '../../../lib/loobrary/types';

jest.mock('../../../lib/auth', () => ({
  getSessionCookie: jest.fn(),
}));

const rows: any[] = [
  {
    _id: 'loob-place-futura-house',
    name: 'Futura House',
    description: 'A Berlin third place for builders, founders and creatives.',
    type: 'venue',
    addressLine1: 'Paul-Lincke-Ufer 39-40',
    city: '10999 Berlin',
    latitude: 52.4961587,
    longitude: 13.4222515,
    website: 'https://www.futura.house',
    addedBy: 'loob',
    email: 'seed-contact@example.com',
    adminUsername: 'loob',
    members: [],
    admins: [],
    tags: [],
    joinPolicy: 'open',
    dataType: 'loobricate',
    isLoobricate: true,
    createdAt: '2026-12-25T00:00:00.000Z',
  },
  {
    _id: 'loob-2',
    name: 'Kiez Werkstatt',
    description: 'A member workshop.',
    type: 'venue',
    addressLine1: 'Weserstrasse 1',
    city: '12045 Berlin',
    latitude: 52.49,
    longitude: 13.43,
    email: 'ada@example.com',
    adminUsername: 'Ada',
    members: ['user-a', 'user-b'],
    admins: ['user-a'],
    tags: [],
    joinPolicy: 'open',
    dataType: 'loobricate',
    isLoobricate: true,
    createdAt: '2026-12-25T00:00:00.000Z',
  },
  {
    // Invite-only: only its admin (user-a) may know it exists.
    _id: 'loob-secret-studio',
    name: 'Studio Hinterhof',
    description: 'A backyard studio behind the courtyard.',
    type: 'venue',
    addressLine1: 'Hinterhof 3',
    city: '10999 Berlin',
    email: 'studio@example.com',
    adminUsername: 'Ada',
    members: ['user-a'],
    admins: ['user-a'],
    tags: [],
    joinPolicy: 'invite',
    dataType: 'loobricate',
    isLoobricate: true,
    createdAt: '2026-12-25T00:00:00.000Z',
  },
];

jest.mock('../../../lib/db/index', () => ({
  getDb: () => ({
    collection: async () => ({
      find: () => ({ toArray: async () => rows.map((r) => ({ ...r })) }),
      findOne: async (filter: any) => rows.find((r) => r._id === filter._id && r.dataType === filter.dataType) || null,
      updateOne: async () => ({ matchedCount: 1, modifiedCount: 1 }),
    }),
  }),
}));

jest.mock('../../../lib/loobrary/blob-store', () => ({
  runWithBlobGraph: (fn: () => any) => fn(),
}));

// The graph layer is where a place is linked to its community; the route tests
// stub it with the same rows, each linked to a `com-<id>` community.
jest.mock('../../../lib/loobrary/loobricates', () => ({
  createLoobricate: jest.fn(),
  ensureLoobricateRowImage: async (_coll: any, row: any) => row,
  listLoobricates: jest.fn(),
  getLoobricate: jest.fn(),
}));

jest.mock('../../../lib/loobrary/curatedPlaces', () => ({
  ensureCuratedPlacesOnce: jest.fn(async () => ({ inserted: [], skipped: [], failed: [] })),
}));

const mockSession = getSessionCookie as jest.Mock;
const mockCurated = ensureCuratedPlacesOnce as jest.Mock;
const graphList = (loobricates.listLoobricates as unknown) as jest.Mock;
const graphGet = (loobricates.getLoobricate as unknown) as jest.Mock;

function rowWithCommunity(r: any) {
  return {
    ...r,
    communityId: `com-${r._id}`,
    community: { id: `com-${r._id}`, name: r.name, loobricateId: r._id, createdAt: r.createdAt },
  };
}

const anonSession = (userId: string, pseudonym: string) => ({
  userId,
  pseudonym,
  email: `${pseudonym.toLowerCase().replace(/\s/g, '')}@example.com`,
  isAnonymous: false,
});

function bodyOf(res: Response) {
  return res.json() as Promise<any>;
}

const PRIVATE_KEYS = ['email', 'members', 'admins', 'adminUsername'];

describe('Loobricate privacy for public callers', () => {
  beforeEach(() => {
    mockSession.mockReset();
    mockSession.mockResolvedValue(null);
    mockCurated.mockClear();
    graphList.mockImplementation(async () => ({
      loobricates: rows.map(rowWithCommunity),
      communities: rows.map((r) => rowWithCommunity(r).community),
    }));
    graphGet.mockImplementation(async (id: string) => {
      const row = rows.map(rowWithCommunity).find((r) => r._id === id);
      if (!row) throw new LoobError(404, 'loobricate_not_found', `No Loobricate "${id}" in the app store`);
      return { loobricate: row, community: row.community };
    });
  });

  describe('GET /api/loobricates (list)', () => {
    it('returns only public fields when signed out', async () => {
      const res = await listLoobricates();
      expect(res.status).toBe(200);
      const body = await bodyOf(res);
      expect(Array.isArray(body)).toBe(true);
      expect(body.map((l: any) => l.id)).toEqual(['loob-place-futura-house', 'loob-2']);
      for (const item of body) {
        for (const key of PRIVATE_KEYS) expect(item).not.toHaveProperty(key);
      }
      expect(JSON.stringify(body)).not.toContain('@example.com');
      const futura = body.find((l: any) => l.id === 'loob-place-futura-house');
      expect(futura.website).toBe('https://www.futura.house');
      expect(futura.unclaimed).toBe(true);
      expect(futura.latitude).toBe(52.4961587);
      expect(futura.longitude).toBe(13.4222515);
      const owned = body.find((l: any) => l.id === 'loob-2');
      expect(owned.unclaimed).toBe(false);
    });

    it('treats an anonymous cookie as signed out', async () => {
      mockSession.mockResolvedValue({ isAnonymous: true, userId: 'anon-1', pseudonym: 'Guest' });
      const res = await listLoobricates();
      const body = await bodyOf(res);
      for (const item of body) {
        for (const key of PRIVATE_KEYS) expect(item).not.toHaveProperty(key);
      }
    });

    it('hides private fields from a signed-in user who is not an admin', async () => {
      mockSession.mockResolvedValue(anonSession('user-c', 'Cleo'));
      const res = await listLoobricates();
      const body = await bodyOf(res);
      for (const item of body) {
        for (const key of PRIVATE_KEYS) expect(item).not.toHaveProperty(key);
      }
      expect(JSON.stringify(body)).not.toContain('@example.com');
    });

    it('keeps the full record for its own admin', async () => {
      mockSession.mockResolvedValue(anonSession('user-a', 'Ada'));
      const res = await listLoobricates();
      const body = await bodyOf(res);
      const owned = body.find((l: any) => l.id === 'loob-2');
      expect(owned.members).toEqual(['user-a', 'user-b']);
      expect(owned.admins).toEqual(['user-a']);
      expect(owned.email).toBe('ada@example.com');
      expect(owned.adminUsername).toBe('Ada');
      // ...and still nothing private about a place they do not admin.
      const futura = body.find((l: any) => l.id === 'loob-place-futura-house');
      for (const key of PRIVATE_KEYS) expect(futura).not.toHaveProperty(key);
    });

    it('carries the id of the community that holds each place\'s shelf', async () => {
      const body = await bodyOf(await listLoobricates());
      const futura = body.find((l: any) => l.id === 'loob-place-futura-house');
      expect(futura.communityId).toBe('com-loob-place-futura-house');
      expect(JSON.stringify(body)).not.toContain('loobricateId');
    });

    it('runs the curated-places step before listing', async () => {
      await listLoobricates();
      expect(mockCurated).toHaveBeenCalled();
    });
  });

  describe('GET /api/loobricates/:id', () => {
    const call = (id: string) =>
      getLoobricate(new Request(`http://localhost/api/loobricates/${id}`), {
        params: Promise.resolve({ loobricateId: id }),
      });

    it('returns public fields only when signed out', async () => {
      const res = await call('loob-place-futura-house');
      expect(res.status).toBe(200);
      const body = await bodyOf(res);
      for (const key of PRIVATE_KEYS) expect(body).not.toHaveProperty(key);
      expect(JSON.stringify(body)).not.toContain('@example.com');
      expect(body.name).toBe('Futura House');
      expect(body.website).toBe('https://www.futura.house');
      expect(body.unclaimed).toBe(true);
    });

    it('returns public fields only to a signed-in non-member', async () => {
      mockSession.mockResolvedValue(anonSession('user-c', 'Cleo'));
      const res = await call('loob-2');
      const body = await bodyOf(res);
      for (const key of PRIVATE_KEYS) expect(body).not.toHaveProperty(key);
    });

    it('keeps the full record for an admin', async () => {
      mockSession.mockResolvedValue(anonSession('user-a', 'Ada'));
      const res = await call('loob-2');
      const body = await bodyOf(res);
      expect(body.members).toEqual(['user-a', 'user-b']);
      expect(body.admins).toEqual(['user-a']);
      expect(body.email).toBe('ada@example.com');
    });

    it('keeps the full record for a member', async () => {
      mockSession.mockResolvedValue(anonSession('user-b', 'Bob'));
      const res = await call('loob-2');
      const body = await bodyOf(res);
      expect(body.members).toEqual(['user-a', 'user-b']);
      expect(body.admins).toEqual(['user-a']);
    });

    it('tells the place page which community shelf to read', async () => {
      const body = await bodyOf(await call('loob-place-futura-house'));
      expect(body.communityId).toBe('com-loob-place-futura-house');
      expect(body.name).toBe('Futura House');
    });

    it('404s for an unknown place', async () => {
      const res = await call('does-not-exist');
      expect(res.status).toBe(404);
    });
  });

  describe('access decided by account id, not by display name', () => {
    const call = (id: string) =>
      getLoobricate(new Request(`http://localhost/api/loobricates/${id}`), {
        params: Promise.resolve({ loobricateId: id }),
      });

    const edit = (method: 'PATCH' | 'PUT', id: string, body: any) =>
      (method === 'PATCH' ? patchLoobricate : putLoobricate)(
        new Request(`http://localhost/api/loobricates/${id}`, {
          method,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }) as any,
        { params: Promise.resolve({ loobricateId: id }) },
      );

    it('does not show an invite-only place to someone who renamed themselves to the admin name', async () => {
      mockSession.mockResolvedValue(anonSession('user-mallory', 'Ada'));

      const list = await bodyOf(await listLoobricates());
      expect(list.map((l: any) => l.id)).not.toContain('loob-secret-studio');
      for (const item of list) {
        for (const key of PRIVATE_KEYS) expect(item).not.toHaveProperty(key);
      }
      expect(JSON.stringify(list)).not.toContain('@example.com');

      // Detail and edit routes refuse the same caller.
      expect((await call('loob-secret-studio')).status).toBe(404);
      expect((await edit('PATCH', 'loob-secret-studio', { name: 'Hijacked' })).status).toBe(403);
      expect((await edit('PUT', 'loob-secret-studio', { name: 'Hijacked' })).status).toBe(403);
      expect((await edit('PATCH', 'loob-2', { name: 'Hijacked' })).status).toBe(403);
    });

    it('hides an invite-only place from a member-only account and from a signed-out caller', async () => {
      // user-b is a member (not admin) of loob-2 and nothing of loob-secret-studio.
      mockSession.mockResolvedValue(anonSession('user-b', 'Ada'));
      expect((await call('loob-secret-studio')).status).toBe(404);
      mockSession.mockResolvedValue(null);
      const list = await bodyOf(await listLoobricates());
      expect(list.map((l: any) => l.id)).not.toContain('loob-secret-studio');
      expect(JSON.stringify(list)).not.toContain('Studio Hinterhof');
    });

    it('still lets the real admin (by account id) see and edit', async () => {
      mockSession.mockResolvedValue(anonSession('user-a', 'Ada Renamed'));
      const list = await bodyOf(await listLoobricates());
      const secret = list.find((l: any) => l.id === 'loob-secret-studio');
      expect(secret).toBeTruthy();
      expect(secret.email).toBe('studio@example.com');

      const res = await call('loob-secret-studio');
      expect(res.status).toBe(200);
      expect((await bodyOf(res)).admins).toEqual(['user-a']);

      const patched = await edit('PATCH', 'loob-secret-studio', { description: 'Now with a kiln.' });
      expect(patched.status).toBe(200);
    });

    it('refuses edits from a signed-out caller', async () => {
      mockSession.mockResolvedValue(null);
      expect((await edit('PATCH', 'loob-2', { name: 'Hijacked' })).status).toBe(401);
      expect((await edit('PUT', 'loob-2', { name: 'Hijacked' })).status).toBe(401);
    });
  });
});
