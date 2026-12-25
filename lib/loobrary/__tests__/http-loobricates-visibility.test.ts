// Loobrary graph router: invite-only Loobricates are visible only to their
// admins and members, decided by the verified account id in the session cookie.
// A display name is user-chosen, so renaming yourself to an admin's name grants nothing.

import { routeLoobrary } from '../http';
import { createSessionToken, SESSION_COOKIE_NAME } from '../../sessionToken';
import * as loobricates from '../loobricates';

jest.mock('../loobricates', () => ({
  listLoobricates: jest.fn(),
  getLoobricate: jest.fn(),
  createLoobricate: jest.fn(),
  joinLoobricate: jest.fn(),
  addResourceToLoobricate: jest.fn(),
}));

const SECRET = 'unit-test-session-secret-0123456789abcdef';

const SECRET_ROW = {
  id: 'loob_secret',
  _id: 'loob_secret',
  name: 'Studio Hinterhof',
  description: 'An invite-only kiln studio in a courtyard.',
  joinPolicy: 'invite',
  admins: ['user-ada'],
  members: ['user-ada', 'user-mem'],
  adminUsername: 'ada',
  email: 'studio@example.com',
  communityId: 'com_secret',
  community: { id: 'com_secret', name: 'Studio Hinterhof', loobricateId: 'loob_secret', createdAt: '2026-01-01T00:00:00.000Z' },
  dataType: 'loobricate',
  addressLine1: 'Hinterhof 3',
  city: 'Berlin',
  latitude: 52.49,
  longitude: 13.43,
};

const OPEN_ROW = {
  id: 'loob_open',
  _id: 'loob_open',
  name: 'Offene Werkstatt',
  description: 'Open workshops for everyone.',
  joinPolicy: 'open',
  admins: ['user-ada'],
  members: ['user-ada', 'user-mem'],
  adminUsername: 'ada',
  email: 'ada@example.com',
  communityId: 'com_open',
  community: { id: 'com_open', name: 'Offene Werkstatt', loobricateId: 'loob_open', createdAt: '2026-01-01T00:00:00.000Z' },
  dataType: 'loobricate',
  addressLine1: 'Weg 1',
  city: 'Berlin',
  latitude: 52.5,
  longitude: 13.42,
};

function cookieFor(session: Record<string, any> | null): Record<string, string> {
  if (!session) return {};
  return { cookie: `${SESSION_COOKIE_NAME}=${createSessionToken(session)}` };
}

async function get(url: string, headers: Record<string, string> = {}) {
  const u = new URL(url, 'http://localhost');
  return routeLoobrary({
    method: 'GET',
    segments: u.pathname.replace(/^\/api\/loobrary\/?/, '').split('/').filter(Boolean),
    query: u.searchParams,
    headers,
    body: undefined,
  });
}

const MALLORY = { userId: 'user-mallory', pseudonym: 'ada', isAnonymous: false };
const ADMIN = { userId: 'user-ada', pseudonym: 'Ada', isAnonymous: false };
const MEMBER = { userId: 'user-mem', pseudonym: 'mem', isAnonymous: false };

describe('Loobrary graph Loobricates visibility', () => {
  const originalSecret = process.env.SESSION_SECRET;

  beforeEach(() => {
    process.env.SESSION_SECRET = SECRET;
    (loobricates.listLoobricates as jest.Mock).mockResolvedValue({
      loobricates: [SECRET_ROW, OPEN_ROW],
      communities: [SECRET_ROW.community, OPEN_ROW.community],
    });
    (loobricates.getLoobricate as jest.Mock).mockImplementation(async (id: string) => {
      if (id === SECRET_ROW.id) return { loobricate: SECRET_ROW, community: SECRET_ROW.community };
      if (id === OPEN_ROW.id) return { loobricate: OPEN_ROW, community: OPEN_ROW.community };
      throw new Error('not found');
    });
  });

  afterAll(() => {
    if (originalSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = originalSecret;
  });

  it('hides an invite-only Loobricate from a signed-out caller', async () => {
    const res = await get('/api/loobrary/loobricates');
    expect(res.status).toBe(200);
    expect(res.body.loobricates.map((l: any) => l.id)).toEqual([OPEN_ROW.id]);
    expect(res.body.communities.map((c: any) => c.id)).toEqual(['com_open']);
    expect(JSON.stringify(res.body)).not.toContain('studio@example.com');
    expect(JSON.stringify(res.body)).not.toContain('adminUsername');
  });

  it('gives a user renamed to the admin display name the public view only', async () => {
    const res = await get('/api/loobrary/loobricates', cookieFor(MALLORY));
    expect(res.status).toBe(200);
    expect(res.body.loobricates.map((l: any) => l.id)).toEqual([OPEN_ROW.id]);
    expect(JSON.stringify(res.body)).not.toContain('Studio Hinterhof');
    expect(JSON.stringify(res.body)).not.toContain('ada@example.com');
    expect(JSON.stringify(res.body)).not.toContain('studio@example.com');

    const detail = await get(`/api/loobrary/loobricates/${SECRET_ROW.id}`, cookieFor(MALLORY));
    expect(detail.status).toBe(404);
  });

  it('shows a member the place but not the private fields', async () => {
    const res = await get('/api/loobrary/loobricates', cookieFor(MEMBER));
    const secret = res.body.loobricates.find((l: any) => l.id === SECRET_ROW.id);
    expect(secret).toBeTruthy();
    expect(secret.email).toBeUndefined();
    expect(secret.adminUsername).toBeUndefined();

    const detail = await get(`/api/loobrary/loobricates/${SECRET_ROW.id}`, cookieFor(MEMBER));
    expect(detail.status).toBe(200);
    expect(detail.body.loobricate.name).toBe('Studio Hinterhof');
    expect(detail.body.loobricate.email).toBeUndefined();
  });

  it('still gives the real admin the full record', async () => {
    const res = await get('/api/loobrary/loobricates', cookieFor(ADMIN));
    const secret = res.body.loobricates.find((l: any) => l.id === SECRET_ROW.id);
    expect(secret).toBeTruthy();
    expect(secret.email).toBe('studio@example.com');
    expect(secret.admins).toEqual(['user-ada']);

    const detail = await get(`/api/loobrary/loobricates/${SECRET_ROW.id}`, cookieFor(ADMIN));
    expect(detail.status).toBe(200);
    expect(detail.body.loobricate.email).toBe('studio@example.com');
  });
});
