import {
  oneLineOf,
  sharedPlaceFromRow,
  placeShareMetadata,
  placeTitle,
  PLACE_NOT_FOUND_TITLE,
} from '../placeShare';

const row = (over: Record<string, any> = {}) => ({
  id: 'loob-place-futura-house',
  name: 'Futura House',
  description: 'A Berlin third place for builders. With a cafe and a gym.',
  type: 'venue',
  joinPolicy: 'open',
  addressLine1: 'Paul-Lincke-Ufer 39-40',
  city: 'Berlin',
  website: 'https://www.futura.house',
  contactEmail: 'secret-owner@example.com',
  ownerId: 'user-owner-1',
  admins: ['user-admin-1'],
  members: ['user-member-1'],
  ...over,
});

describe('placeShare — what a shared place link may show', () => {
  it('keeps only the public fields', () => {
    const place = sharedPlaceFromRow(row())!;
    expect(place.name).toBe('Futura House');
    expect(place.address).toBe('Paul-Lincke-Ufer 39-40, Berlin');
    expect(place.website).toBe('https://www.futura.house');
    expect(place.oneLine).toBe('A Berlin third place for builders.');
    const json = JSON.stringify(place);
    expect(json).not.toContain('secret-owner@example.com');
    expect(json).not.toContain('user-owner-1');
    expect(json).not.toContain('user-admin-1');
  });

  it('turns a long description into one tidy line', () => {
    const long = 'word '.repeat(80);
    expect(oneLineOf(long, 40).length).toBeLessThanOrEqual(40);
    expect(oneLineOf('  a   b  ')).toBe('a b');
  });

  it('ignores a cover photo that is not on the web', () => {
    expect(sharedPlaceFromRow(row({ coverPhoto: 'javascript:alert(1)' }))!.coverPhoto).toBeNull();
    expect(sharedPlaceFromRow(row({ coverPhoto: 'https://cdn.example/a.jpg' }))!.coverPhoto).toBe(
      'https://cdn.example/a.jpg'
    );
  });

  it('gives a public place its own title, description and preview card', () => {
    const place = sharedPlaceFromRow(row())!;
    const meta = placeShareMetadata(place, { origin: 'https://loob.vercel.app', path: `/place/${place.id}` });
    expect(meta.title).toBe('Futura House · Loob');
    expect(placeTitle(place)).toBe('Futura House · Loob');
    expect(meta.description).toContain('A Berlin third place for builders.');
    expect(meta.openGraph.title).toBe('Futura House · Loob');
    expect(meta.openGraph.url).toBe('https://loob.vercel.app/place/loob-place-futura-house');
    expect(meta.openGraph.images[0].url).toBe('https://loob.vercel.app/api/place-preview/loob-place-futura-house');
    expect(meta.twitter.card).toBe('summary_large_image');
  });

  it('uses the place photo for the preview when there is one', () => {
    const place = sharedPlaceFromRow(row({ coverPhoto: 'https://cdn.example/cover.jpg' }))!;
    const meta = placeShareMetadata(place, { origin: 'https://loob.vercel.app', path: `/place/${place.id}` });
    expect(meta.openGraph.images[0].url).toBe('https://cdn.example/cover.jpg');
  });

  it('gives an unknown or invite-only id a name-free card', () => {
    const meta = placeShareMetadata(null, { origin: 'https://loob.vercel.app', path: '/place/whatever' });
    expect(meta.title).toBe(PLACE_NOT_FOUND_TITLE);
    expect(meta.robots).toEqual({ index: false, follow: false });
    const json = JSON.stringify(meta);
    expect(json).not.toContain('Futura');
    expect(json).not.toContain('cover');
    expect(meta.openGraph).toBeUndefined();
    expect(meta.twitter).toBeUndefined();
  });

  it('returns null for a row with no id', () => {
    expect(sharedPlaceFromRow(null)).toBeNull();
    expect(sharedPlaceFromRow({ name: 'No id' })).toBeNull();
  });
});
