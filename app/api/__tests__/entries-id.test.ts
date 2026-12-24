import { NextRequest } from 'next/server';
import { GET, PATCH } from '../entries/[id]/route';
import { getSessionCookie } from '../../../lib/auth';

jest.mock('../../../lib/auth', () => ({
  getSessionCookie: jest.fn(),
}));
const mockSession = getSessionCookie as jest.Mock;

const docs: any[] = [];
const collectionCalls: string[] = [];
const entriesCollection = {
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

jest.mock('../../../lib/db/index', () => ({
  getDb: () => ({
    collection: async (name: string) => {
      collectionCalls.push(name);
      if (name !== 'entries') throw new Error(`Unexpected collection: ${name}`);
      return entriesCollection;
    },
  }),
}));

const ownerSession = {
  userId: 'user-a',
  pseudonym: 'Ada',
  email: 'ada@example.com',
  isAnonymous: false,
  hasChosenCompanion: true,
  discoveredCompanions: [],
  connectedLoobricates: [],
};

function patchRequest(body: any) {
  return new NextRequest('http://localhost/api/entries/entry-a', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe('/api/entries/[id]', () => {
  beforeEach(() => {
    docs.length = 0;
    collectionCalls.length = 0;
    entriesCollection.findOne.mockClear();
    entriesCollection.updateOne.mockClear();
    docs.push(
      {
        _id: 'entry-a',
        dataType: 'userEntry',
        createdBy: 'user-a',
        title: 'Old drill',
        description: 'Cordless',
        status: 'available',
        photos: ['/old.jpg'],
        location: 'Kreuzberg',
      },
      {
        _id: 'entry-b',
        dataType: 'userEntry',
        createdBy: 'user-b',
        title: 'Someone else’s ladder',
        description: 'Aluminium',
        status: 'available',
        photos: [],
        location: 'Neukölln',
      },
    );
    mockSession.mockReset();
    mockSession.mockResolvedValue(ownerSession);
  });

  it('reads entries from the entries collection', async () => {
    const res = await GET(
      new NextRequest('http://localhost/api/entries/entry-a'),
      context('entry-a'),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).title).toBe('Old drill');
    expect(collectionCalls).toEqual(['entries']);
  });

  it('requires a signed-in account to edit', async () => {
    mockSession.mockResolvedValue(null);
    const res = await PATCH(patchRequest({ title: 'New title' }), context('entry-a'));
    expect(res.status).toBe(401);
    expect(entriesCollection.updateOne).not.toHaveBeenCalled();
  });

  it('refuses edits to another account’s entry', async () => {
    const res = await PATCH(patchRequest({ title: 'Hijacked' }), context('entry-b'));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/only edit your own/);
    expect(entriesCollection.updateOne).not.toHaveBeenCalled();
  });

  it('updates the entry in the entries collection and ignores protected fields', async () => {
    const res = await PATCH(
      patchRequest({
        title: '  Fixed drill  ',
        description: 'New chuck',
        status: 'maintenance',
        photos: ['/new-1.jpg', '/new-2.jpg'],
        location: 'Kreuzberg',
        createdBy: 'user-b',
        dataType: 'memory',
        _id: 'entry-b',
        evil: true,
      }),
      context('entry-a'),
    );

    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload).toMatchObject({
      _id: 'entry-a',
      title: 'Fixed drill',
      description: 'New chuck',
      status: 'maintenance',
      photos: ['/new-1.jpg', '/new-2.jpg'],
      createdBy: 'user-a',
      dataType: 'userEntry',
    });
    expect(payload).not.toHaveProperty('evil');
    expect(collectionCalls).toEqual(['entries']);
    expect(collectionCalls).not.toContain('library');
    expect(docs.find((d) => d._id === 'entry-b').title).toBe('Someone else’s ladder');
  });

  it('returns 404 for a missing entry', async () => {
    const res = await PATCH(patchRequest({ title: 'New' }), context('missing'));
    expect(res.status).toBe(404);
  });

  it('validates editable fields', async () => {
    const blankTitle = await PATCH(patchRequest({ title: '   ' }), context('entry-a'));
    expect(blankTitle.status).toBe(400);

    const tooManyPhotos = await PATCH(
      patchRequest({ photos: ['1', '2', '3', '4', '5', '6'] }),
      context('entry-a'),
    );
    expect(tooManyPhotos.status).toBe(400);
    expect((await tooManyPhotos.json()).error).toMatch(/Maximum 5/);

    const badStatus = await PATCH(patchRequest({ status: 'hacked' }), context('entry-a'));
    expect(badStatus.status).toBe(400);

    const noFields = await PATCH(
      patchRequest({ createdBy: 'user-b', dataType: 'memory' }),
      context('entry-a'),
    );
    expect(noFields.status).toBe(400);
    expect(entriesCollection.updateOne).not.toHaveBeenCalled();
  });
});
