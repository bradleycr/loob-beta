import { NextRequest } from 'next/server';
import { GET, POST } from '../entries/route';
import { getLibraryCollection, getSessionCookie } from '../../../lib/auth';

jest.mock('../../../lib/auth', () => ({
  getSessionCookie: jest.fn(),
  getLibraryCollection: jest.fn(),
}));
const mockSession = getSessionCookie as jest.Mock;
const mockLibrary = getLibraryCollection as jest.Mock;

/** Loobricate rows the entries route reads to check who may add to a place. */
const places: any[] = [];
const libraryCollection = {
  findOne: jest.fn(async (query: Record<string, any>) =>
    places.find((doc) => matches(doc, query)) || null,
  ),
};

const ownerSession = {
  userId: 'user-a',
  pseudonym: 'Ada',
  email: 'ada@example.com',
  isAnonymous: false,
  hasChosenCompanion: true,
  discoveredCompanions: [],
  connectedLoobricates: [],
};

const docs: any[] = [];
let insertId = 0;

function matches(doc: any, query: Record<string, any>) {
  return Object.entries(query).every(([key, value]) => doc[key] === value);
}

const collection = {
  insertOne: jest.fn(async (doc: any) => {
    const _id = `entry-${++insertId}`;
    docs.push({ ...doc, _id });
    return { insertedId: _id };
  }),
  find: jest.fn((query: Record<string, any>) => ({
    toArray: async () => docs.filter((doc) => matches(doc, query)),
  })),
};

jest.mock('../../../lib/astradb', () => ({
  getCollection: jest.fn(async () => collection),
}));

const resolveResourcePhotos = jest.fn(async (photos?: string[]) =>
  photos && photos.length > 0 ? photos : ['/generated/cover.svg'],
);
jest.mock('../../../lib/generatedImages', () => ({
  resolveResourcePhotos: (...args: any[]) => resolveResourcePhotos(...args),
}));

const offerResource = jest.fn((..._args: any[]) => ({ id: 'res-1' }));
const registerAgent = jest.fn((..._args: any[]) => ({ id: 'agent-1' }));
const findAgentByOwner = jest.fn((..._args: any[]) => null);
const listCommunities = jest.fn((..._args: any[]) => []);
const syncLoobricates = jest.fn(async (..._args: any[]) => {});
jest.mock('../../../lib/loobrary/engine', () => ({
  offerResource: (...args: any[]) => offerResource(...args),
  registerAgent: (...args: any[]) => registerAgent(...args),
  findAgentByOwner: (...args: any[]) => findAgentByOwner(...args),
  listCommunities: (...args: any[]) => listCommunities(...args),
  syncLoobricates: (...args: any[]) => syncLoobricates(...args),
}));

jest.mock('../../../lib/loobrary/blob-store', () => ({
  runWithBlobGraph: jest.fn(async (fn: () => any) => fn()),
}));

function postRequest(body: any) {
  return new NextRequest('http://localhost/api/entries', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/entries', () => {
  beforeEach(() => {
    docs.length = 0;
    insertId = 0;
    places.length = 0;
    mockLibrary.mockReset();
    mockLibrary.mockResolvedValue(libraryCollection);
    libraryCollection.findOne.mockClear();
    collection.insertOne.mockClear();
    collection.find.mockClear();
    resolveResourcePhotos.mockClear();
    offerResource.mockClear();
    mockSession.mockReset();
    mockSession.mockResolvedValue(ownerSession);
  });

  it('rejects unauthenticated writers', async () => {
    mockSession.mockResolvedValue(null);
    const res = await POST(
      postRequest({
        title: 'Drill',
        description: 'Cordless',
        offeringType: 'gear',
      }),
    );
    expect(res.status).toBe(401);
    expect(collection.insertOne).not.toHaveBeenCalled();
  });

  it('requires title, description, and offeringType', async () => {
    const res = await POST(postRequest({ title: 'Drill' }));
    expect(res.status).toBe(400);
    expect(collection.insertOne).not.toHaveBeenCalled();
  });

  it('rejects malformed photo lists and more than five images', async () => {
    const base = { title: 'Drill', description: 'Cordless', offeringType: 'gear' };

    const notArray = await POST(postRequest({ ...base, photos: 'one.jpg' }));
    expect(notArray.status).toBe(400);

    const tooMany = await POST(
      postRequest({ ...base, photos: ['1', '2', '3', '4', '5', '6'] }),
    );
    expect(tooMany.status).toBe(400);
    expect((await tooMany.json()).error).toMatch(/Maximum 5/);
    expect(collection.insertOne).not.toHaveBeenCalled();
  });

  it('forces ownership from the session and generates a cover when none is supplied', async () => {
    const res = await POST(
      postRequest({
        _id: 'chosen-by-client',
        title: 'Community workshop',
        description: 'Shared tools and benches',
        offeringType: 'venue',
        createdBy: 'user-b',
        creatorPseudonym: 'Mallory',
        dataType: 'memory',
      }),
    );

    expect(res.status).toBe(201);
    const payload = await res.json();
    expect(payload._id).toBe('entry-1');
    expect(payload.loobraryResourceId).toBe('res-1');
    expect(resolveResourcePhotos).toHaveBeenCalledWith(undefined, {
      title: 'Community workshop',
      kind: 'space',
      tags: [],
      seed: ':Community workshop',
    });
    expect(docs[0]).toMatchObject({
      title: 'Community workshop',
      photos: ['/generated/cover.svg'],
      dataType: 'userEntry',
      createdBy: 'user-a',
      creatorPseudonym: 'Ada',
    });
    expect(docs[0]._id).toBe('entry-1');
    expect(docs[0]._id).not.toBe('chosen-by-client');
    expect(offerResource).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: 'agent-1',
        kind: 'space',
        title: 'Community workshop',
        photos: ['/generated/cover.svg'],
      }),
    );
  });

  it('keeps the saved entry when graph mirroring fails', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    offerResource.mockImplementationOnce(() => {
      throw new Error('graph offline');
    });

    const res = await POST(
      postRequest({
        title: 'Bike pump',
        description: 'Floor pump',
        offeringType: 'gear',
      }),
    );

    expect(res.status).toBe(201);
    const payload = await res.json();
    expect(payload._id).toBe('entry-1');
    expect(payload.loobraryResourceId).toBeUndefined();
    expect(docs).toHaveLength(1);
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  describe('adding to a place', () => {
    const base = {
      title: 'Bike pump',
      description: 'Floor pump',
      offeringType: 'gear',
    };

    it('lets a member add to an invite-only place', async () => {
      places.push({ _id: 'place-1', dataType: 'loobricate', joinPolicy: 'invite', members: ['user-a'] });
      const res = await POST(postRequest({ ...base, loobricateId: 'place-1' }));
      expect(res.status).toBe(201);
      expect(libraryCollection.findOne).toHaveBeenCalledWith({
        _id: 'place-1',
        dataType: 'loobricate',
      });
    });

    it('refuses an invite-only place to someone who is not a member', async () => {
      places.push({ _id: 'place-1', dataType: 'loobricate', joinPolicy: 'invite', members: ['user-b'] });
      const res = await POST(postRequest({ ...base, loobricateId: 'place-1' }));
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ code: 'invite_only' });
      expect(collection.insertOne).not.toHaveBeenCalled();
    });

    it('lets any signed-in person add to an open place', async () => {
      places.push({ _id: 'place-2', dataType: 'loobricate', joinPolicy: 'open', members: [] });
      const res = await POST(postRequest({ ...base, loobricateId: 'place-2' }));
      expect(res.status).toBe(201);
    });

    it('refuses a place that does not exist', async () => {
      const res = await POST(postRequest({ ...base, loobricateId: 'ghost' }));
      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ code: 'loobricate_not_found' });
      expect(collection.insertOne).not.toHaveBeenCalled();
    });
  });

  it('filters listings by owner and offering type', async () => {
    docs.push(
      { _id: 'a', dataType: 'userEntry', createdBy: 'user-a', offeringType: 'gear' },
      { _id: 'b', dataType: 'userEntry', createdBy: 'user-a', offeringType: 'venue' },
      { _id: 'c', dataType: 'userEntry', createdBy: 'user-b', offeringType: 'gear' },
    );

    const res = await GET(
      new NextRequest('http://localhost/api/entries?userId=user-a&offeringType=gear'),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      expect.objectContaining({ _id: 'a' }),
    ]);
    expect(collection.find).toHaveBeenCalledWith({
      dataType: 'userEntry',
      createdBy: 'user-a',
      offeringType: 'gear',
    });
  });
});
