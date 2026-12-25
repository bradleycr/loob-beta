// A place's shelf is the set of Loobrary resources stored against its community.
// Reading the shelf by community id must obey the same rule as the place itself:
// an invite-only shelf is visible to its members and admins only (by verified
// account id), and the count on the Loobrary card must equal what the shelf
// returns.

import { routeLoobrary } from '../http';
import { createSessionToken, SESSION_COOKIE_NAME } from '../../sessionToken';
import * as loobricates from '../loobricates';
import * as engine from '../engine';

jest.mock('../loobricates', () => ({
  listLoobricates: jest.fn(),
  getLoobricate: jest.fn(),
  createLoobricate: jest.fn(),
  joinLoobricate: jest.fn(),
  addResourceToLoobricate: jest.fn(),
}));

jest.mock('../engine', () => ({
  listResources: jest.fn(),
  countResourcesByCommunity: jest.fn(),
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
};

const SHELF = [
  { id: 'res_kiln', kind: 'item', title: 'Kiln', description: 'Top-loading', communityId: 'com_secret', owner: { name: 'Ada' } },
  { id: 'res_glaze', kind: 'item', title: 'Glaze shelf', description: 'Shared glazes', communityId: 'com_secret', owner: { name: 'Ada' } },
  { id: 'res_bench', kind: 'space', title: 'Workbench', description: 'Two metres', communityId: 'com_open', owner: { name: 'Mem' } },
];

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

const VISITOR = null;
const MEMBER = { userId: 'user-mem', pseudonym: 'mem', isAnonymous: false };
const NON_MEMBER = { userId: 'user-non', pseudonym: 'ada', isAnonymous: false };
const ADMIN = { userId: 'user-ada', pseudonym: 'Ada', isAnonymous: false };

describe('A place shelf read by community id', () => {
  const originalSecret = process.env.SESSION_SECRET;

  beforeEach(() => {
    process.env.SESSION_SECRET = SECRET;
    (loobricates.listLoobricates as jest.Mock).mockResolvedValue({
      loobricates: [SECRET_ROW, OPEN_ROW],
      communities: [SECRET_ROW.community, OPEN_ROW.community],
    });
    (engine.listResources as jest.Mock).mockImplementation((opts: any = {}) =>
      SHELF.filter((r) => !opts.communityId || r.communityId === opts.communityId)
    );
    (engine.countResourcesByCommunity as jest.Mock).mockReturnValue({ com_secret: 2, com_open: 1 });
  });

  afterAll(() => {
    if (originalSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = originalSecret;
  });

  it('shows a visitor only the open shelf and hides the invite-only one', async () => {
    const secret = await get('/api/loobrary/resources?communityId=com_secret', cookieFor(VISITOR));
    expect(secret.status).toBe(200);
    expect(secret.body.resources).toEqual([]);

    const open = await get('/api/loobrary/resources?communityId=com_open', cookieFor(VISITOR));
    expect(open.body.resources.map((r: any) => r.title)).toEqual(['Workbench']);

    const all = await get('/api/loobrary/resources', cookieFor(VISITOR));
    expect(all.body.resources.map((r: any) => r.id)).toEqual(['res_bench']);
  });

  it('shows a member the invite-only shelf', async () => {
    const res = await get('/api/loobrary/resources?communityId=com_secret', cookieFor(MEMBER));
    expect(res.status).toBe(200);
    expect(res.body.resources.map((r: any) => r.title)).toEqual(['Kiln', 'Glaze shelf']);
  });

  it('hides the invite-only shelf from someone who is not a member', async () => {
    const res = await get('/api/loobrary/resources?communityId=com_secret', cookieFor(NON_MEMBER));
    expect(res.status).toBe(200);
    expect(res.body.resources).toEqual([]);
  });

  it('shows an admin the invite-only shelf', async () => {
    const res = await get('/api/loobrary/resources?communityId=com_secret', cookieFor(ADMIN));
    expect(res.body.resources.map((r: any) => r.title)).toEqual(['Kiln', 'Glaze shelf']);
  });

  it('gives the card a count that agrees with the shelf', async () => {
    const list = await get('/api/loobrary/loobricates', cookieFor(VISITOR));
    const openCard = list.body.loobricates.find((l: any) => l.id === 'loob_open');
    expect(openCard.resourceCount).toBe(1);
    const openShelf = await get(`/api/loobrary/resources?communityId=${openCard.communityId}`, cookieFor(VISITOR));
    expect(openShelf.body.resources).toHaveLength(openCard.resourceCount);
    // The invite-only place is not listed at all for a visitor, so its count
    // cannot leak either.
    expect(list.body.loobricates.some((l: any) => l.id === 'loob_secret')).toBe(false);

    const memberList = await get('/api/loobrary/loobricates', cookieFor(MEMBER));
    const secretCard = memberList.body.loobricates.find((l: any) => l.id === 'loob_secret');
    expect(secretCard.resourceCount).toBe(2);
    const memberShelf = await get(`/api/loobrary/resources?communityId=${secretCard.communityId}`, cookieFor(MEMBER));
    expect(memberShelf.body.resources).toHaveLength(secretCard.resourceCount);
  });

  it('never puts private fields or a resource count into the public shelf view', async () => {
    const list = await get('/api/loobrary/loobricates', cookieFor(VISITOR));
    const openCard = list.body.loobricates.find((l: any) => l.id === 'loob_open');
    expect(openCard.email).toBeUndefined();
    expect(openCard.members).toBeUndefined();
    expect(openCard.admins).toBeUndefined();
    expect(openCard.adminUsername).toBeUndefined();
    // The shelf's community id is what the place page reads; the admin's id is not.
    expect(openCard.communityId).toBe('com_open');
  });
});
