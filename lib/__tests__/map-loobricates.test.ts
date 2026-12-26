import {
  CITY_RADIUS_M,
  LOOBRICATE_UNLOCK_RADIUS_M,
  isGeneratedPlaceImage,
  isInCity,
  isOutOfCity,
  isUploadedPlaceImage,
  loobricateTypeLabel,
  placesInCity,
  toMapLoobricate,
} from '@/lib/map/loobricates';

const savedDoc = {
  _id: 'loob-1',
  dataType: 'loobricate',
  isLoobricate: true,
  name: 'Kottbusser Tool Circle',
  description: 'A shared bench and lending shelf for the Kiez.',
  type: 'community',
  joinPolicy: 'open',
  location: 'Kottbusser Damm 103A',
  latitude: 52.4933,
  longitude: 13.4244,
  profilePhoto: 'https://example.com/photo.jpg',
  email: 'owner@example.com',
  admins: ['user-a'],
  members: ['user-a', 'user-b'],
  entries: [{ private: true }],
};

describe('toMapLoobricate', () => {
  it('keeps only the public map fields', () => {
    const out = toMapLoobricate(savedDoc);
    expect(out).toEqual({
      id: 'loob-1',
      name: 'Kottbusser Tool Circle',
      type: 'community',
      description: 'A shared bench and lending shelf for the Kiez.',
      image: 'https://example.com/photo.jpg',
      latitude: 52.4933,
      longitude: 13.4244,
      locationLabel: 'Kottbusser Damm 103A',
      joinPolicy: 'open',
    });
    expect(Object.keys(out!).sort()).toEqual(
      [
        'description',
        'id',
        'image',
        'joinPolicy',
        'latitude',
        'locationLabel',
        'longitude',
        'name',
        'type',
      ].sort()
    );
    const serialized = JSON.stringify(out);
    expect(serialized).not.toContain('owner@example.com');
    expect(serialized).not.toContain('admins');
    expect(serialized).not.toContain('members');
    expect(serialized).not.toContain('entries');
    expect(serialized).not.toContain('dataType');
  });

  it('drops Loobricates with no saved location — no invented points', () => {
    expect(toMapLoobricate({ ...savedDoc, latitude: undefined, longitude: undefined })).toBeNull();
    expect(toMapLoobricate({ ...savedDoc, latitude: null, longitude: null })).toBeNull();
    expect(toMapLoobricate({ ...savedDoc, latitude: 'abc', longitude: 'def' })).toBeNull();
    expect(toMapLoobricate({ ...savedDoc, latitude: 0, longitude: 0 })).toBeNull();
    expect(toMapLoobricate({ ...savedDoc, latitude: 999, longitude: 13.4 })).toBeNull();
  });

  it('reads a location object with latitude/longitude or lat/lng', () => {
    const nested = {
      ...savedDoc,
      location: { label: 'Kreuzberg', latitude: 52.49, longitude: 13.42 },
      latitude: undefined,
      longitude: undefined,
    };
    expect(toMapLoobricate(nested)).toMatchObject({
      latitude: 52.49,
      longitude: 13.42,
      locationLabel: 'Kreuzberg',
    });
    const lngLat = {
      ...savedDoc,
      location: { lat: 52.5, lng: 13.4 },
      latitude: undefined,
      longitude: undefined,
    };
    expect(toMapLoobricate(lngLat)).toMatchObject({ latitude: 52.5, longitude: 13.4 });
  });

  it('reads London in GeoJSON location.coordinates as [longitude, latitude]', () => {
    const geoJson = {
      ...savedDoc,
      location: { label: 'London', coordinates: [-0.1276, 51.5072] },
      latitude: undefined,
      longitude: undefined,
    };
    const out = toMapLoobricate(geoJson);
    expect(out?.latitude).toBe(51.5072);
    expect(out?.longitude).toBe(-0.1276);
  });

  it('accepts numeric strings saved by form inputs', () => {
    const out = toMapLoobricate({ ...savedDoc, latitude: '52.4933', longitude: '13.4244' });
    expect(out).toMatchObject({ latitude: 52.4933, longitude: 13.4244 });
  });

  it('trims the description to a short plain-text summary', () => {
    const out = toMapLoobricate({ ...savedDoc, description: `  Hello\n\n  ${'x'.repeat(400)} ` });
    expect(out!.description.length).toBeLessThanOrEqual(160);
    expect(out!.description).not.toContain('\n');
    expect(out!.description.endsWith('…')).toBe(true);
  });

  it('normalises friendly type names and keeps join policy intact', () => {
    expect(toMapLoobricate({ ...savedDoc, type: 'Venue' })?.type).toBe('venue');
    expect(loobricateTypeLabel('venue')).toBe('Venue');
    expect(loobricateTypeLabel('gear')).toBe('Gear');
    expect(loobricateTypeLabel('talent')).toBe('Talent');
    expect(loobricateTypeLabel('community')).toBe('Community');
    expect(loobricateTypeLabel('somethingElse')).toBe('Community');
    expect(toMapLoobricate({ ...savedDoc, joinPolicy: 'invite' })?.joinPolicy).toBe('invite');
    expect(toMapLoobricate({ ...savedDoc, joinPolicy: 'weird' })?.joinPolicy).toBe('open');
  });

  it('ignores non-Loobricate documents and unnamed rows', () => {
    expect(toMapLoobricate({ ...savedDoc, dataType: 'userEntry', isLoobricate: false })).toBeNull();
    expect(toMapLoobricate({ ...savedDoc, name: '   ' })).toBeNull();
  });

  it('keeps the 100 m unlock radius the map copy promises', () => {
    expect(LOOBRICATE_UNLOCK_RADIUS_M).toBe(100);
  });
});

describe('only spaces in your city', () => {
  const BERLIN = { lat: 52.4961587, lng: 13.4222515 }; // Futura House
  const POTSDAM = { lat: 52.3906, lng: 13.0645 };
  const HAMBURG = { lat: 53.5511, lng: 9.9937 };
  const SAN_FRANCISCO = { lat: 37.7749, lng: -122.4194 };

  const spaces = [
    { id: 'futura', latitude: BERLIN.lat, longitude: BERLIN.lng },
    { id: 'potsdam', latitude: POTSDAM.lat, longitude: POTSDAM.lng },
    { id: 'hamburg', latitude: HAMBURG.lat, longitude: HAMBURG.lng },
  ];

  it('uses one named 40 km constant', () => {
    expect(CITY_RADIUS_M).toBe(40_000);
  });

  it('keeps only spaces within 40 km of the viewer', () => {
    expect(placesInCity(spaces, BERLIN).map((p) => p.id)).toEqual(['futura', 'potsdam']);
    expect(placesInCity(spaces, POTSDAM).map((p) => p.id)).toEqual(['futura', 'potsdam']);
    expect(placesInCity(spaces, HAMBURG).map((p) => p.id)).toEqual(['hamburg']);
    expect(placesInCity(spaces, SAN_FRANCISCO)).toEqual([]);
  });

  it('shows everything when the location is off (the look-around map)', () => {
    expect(placesInCity(spaces, null).map((p) => p.id)).toEqual(['futura', 'potsdam', 'hamburg']);
  });

  it('agrees on who is in and who is out of the city', () => {
    const place = (p: { lat: number; lng: number }) => ({ latitude: p.lat, longitude: p.lng });
    expect(isInCity(place(BERLIN), BERLIN)).toBe(true);
    expect(isInCity(place(POTSDAM), BERLIN)).toBe(true); // ~27 km
    expect(isInCity(place(HAMBURG), BERLIN)).toBe(false);
    expect(isOutOfCity(place(HAMBURG), BERLIN)).toBe(true);
    expect(isOutOfCity(place(POTSDAM), BERLIN)).toBe(false);
    // The radius is a parameter, and 40 km is the default.
    expect(isInCity(place(POTSDAM), BERLIN, 10_000)).toBe(false);
  });
});

describe('uploaded pictures versus the automatic initials pictures', () => {
  it('treats server-generated loobricate SVG artwork as generated', () => {
    expect(
      isGeneratedPlaceImage(
        '/api/images/loob-images/loobricates/f8e3ea6e507b9988cf27f8ff-loobricate-d2ace31c088d.svg'
      )
    ).toBe(true);
    expect(isGeneratedPlaceImage('loobricate-09e5b5c0ea32.svg')).toBe(true);
    expect(isGeneratedPlaceImage('data:image/svg+xml;charset=utf-8,%3Csvg%3E')).toBe(true);
    expect(isUploadedPlaceImage('loobricate-09e5b5c0ea32.svg')).toBe(false);
    expect(isUploadedPlaceImage('data:image/svg+xml;charset=utf-8,%3Csvg%3E')).toBe(false);
  });

  it('counts a real upload (photo, and a cover path with profilePhotoPath set) as uploaded', () => {
    const upload =
      'https://example.supabase.co/storage/v1/object/public/entry-photos/loob-1/room.jpg';
    expect(isUploadedPlaceImage(upload)).toBe(true);
    expect(isGeneratedPlaceImage(upload)).toBe(false);
    expect(isUploadedPlaceImage(upload, 'loob-1/room.jpg')).toBe(true);
    // No picture at all is not an upload.
    expect(isUploadedPlaceImage(null)).toBe(false);
    expect(isUploadedPlaceImage('')).toBe(false);
  });

  it('drops the automatic initials picture from the map payload so the icon shows', () => {
    const generated = toMapLoobricate({
      ...savedDoc,
      profilePhoto:
        '/api/images/loob-images/loobricates/f8e3ea6e507b9988cf27f8ff-loobricate-d2ace31c088d.svg',
    });
    expect(generated?.image).toBeNull();
    const uploaded = toMapLoobricate({
      ...savedDoc,
      profilePhoto: 'https://example.com/photo.jpg',
    });
    expect(uploaded?.image).toBe('https://example.com/photo.jpg');
  });
});
