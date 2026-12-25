import { GET } from '../mapData/route';
import { getCollection } from '@/lib/astradb';

jest.mock('@/lib/astradb', () => ({
  getCollection: jest.fn(),
}));

const mockGetCollection = getCollection as jest.Mock;

const secretDoc = {
  _id: 'loob-1',
  dataType: 'loobricate',
  isLoobricate: true,
  name: 'Kottbusser Tool Circle',
  description: 'A shared bench and lending shelf.',
  type: 'community',
  joinPolicy: 'open',
  location: 'Kottbusser Damm',
  latitude: 52.4933,
  longitude: 13.4244,
  email: 'owner@example.com',
  adminUsername: 'ada',
  admins: ['user-a'],
  members: ['user-a', 'user-b'],
  entries: [{ text: 'private note' }],
  dataType2: 'nope',
};

const placedDoc = {
  _id: 'loob-2',
  dataType: 'loobricate',
  name: 'Kreuzberg Gear Library',
  description: 'Drills and ladders to borrow.',
  type: 'gear',
  joinPolicy: 'invite',
  latitude: '52.498',
  longitude: '13.418',
  profilePhoto: 'https://example.com/gear.jpg',
  email: 'gear@example.com',
  admins: ['user-c'],
  members: ['user-c'],
};

const unplacedDoc = {
  _id: 'loob-3',
  dataType: 'loobricate',
  name: 'Nowhere Club',
  description: 'No location saved yet.',
  email: 'nowhere@example.com',
  admins: ['user-d'],
  members: ['user-d'],
};

const userEntryDoc = {
  _id: 'entry-1',
  dataType: 'userEntry',
  title: 'Private entry',
  text: 'should never appear',
  email: 'private@example.com',
};

function mockDocs(docs: any[]) {
  const toArray = jest.fn().mockResolvedValue(docs);
  const find = jest.fn().mockReturnValue({ toArray });
  mockGetCollection.mockResolvedValue({ find });
  return { find, toArray };
}

describe('GET /api/mapData', () => {
  beforeEach(() => {
    mockGetCollection.mockReset();
  });

  it('returns only Loobricates with a real location, and only public fields', async () => {
    mockDocs([secretDoc, placedDoc, unplacedDoc, userEntryDoc]);
    const res = await GET(new Request('http://localhost/api/mapData'));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const body = await res.json();

    expect(body.loobricates).toHaveLength(2);
    expect(body.loobricates.map((l: any) => l.id)).toEqual(['loob-1', 'loob-2']);
    expect(body).not.toHaveProperty('entries');
    expect(body.loobricates[0]).toEqual({
      id: 'loob-1',
      name: 'Kottbusser Tool Circle',
      type: 'community',
      description: 'A shared bench and lending shelf.',
      image: null,
      latitude: 52.4933,
      longitude: 13.4244,
      locationLabel: 'Kottbusser Damm',
      joinPolicy: 'open',
    });
    expect(body.loobricates[1]).toMatchObject({
      id: 'loob-2',
      type: 'gear',
      joinPolicy: 'invite',
      latitude: 52.498,
      longitude: 13.418,
      image: 'https://example.com/gear.jpg',
    });
  });

  it('never leaks emails, admins, members or private entries', async () => {
    mockDocs([secretDoc, placedDoc, unplacedDoc, userEntryDoc]);
    const res = await GET(new Request('http://localhost/api/mapData'));
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain('owner@example.com');
    expect(text).not.toContain('gear@example.com');
    expect(text).not.toContain('nowhere@example.com');
    expect(text).not.toContain('private@example.com');
    expect(text).not.toContain('admins');
    expect(text).not.toContain('members');
    expect(text).not.toContain('private note');
    expect(text).not.toContain('should never appear');
    expect(text).not.toContain('userEntry');
    expect(text).not.toContain('Nowhere Club');
  });

  it('drops every Loobricate when none has a saved location (no Berlin fallback)', async () => {
    mockDocs([unplacedDoc]);
    const res = await GET(new Request('http://localhost/api/mapData'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ loobricates: [] });
  });

  it('returns an empty map when the store has nothing yet', async () => {
    mockDocs([]);
    const res = await GET(new Request('http://localhost/api/mapData'));
    expect(await res.json()).toEqual({ loobricates: [] });
  });
});
