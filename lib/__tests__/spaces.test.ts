import {
  buildSpaceCards,
  displayCity,
  distanceLabel,
  kmBetween,
  personCity,
  spacePlaceLine,
  spaceTypeLabel,
  type SpaceLike,
} from '../loobrary/spaces';

const BERLIN = { latitude: 52.499, longitude: 13.418 };
const LISBON = { latitude: 38.722, longitude: -9.139 };
const SYDNEY = { latitude: -33.868, longitude: 151.207 };

const koma = {
  id: 'loob_komma',
  name: 'Koma',
  description: 'A tool library on the corner',
  address: 'Kottbusser Damm 1, 10967 Berlin',
  city: 'Berlin',
  type: 'venue',
  latitude: 52.495,
  longitude: 13.424,
} satisfies SpaceLike;

const lisbon = {
  id: 'loob_lisbon',
  name: 'Lisbon Bike Kitchen',
  description: 'Fix your bike',
  address: 'Rua X, Lisbon',
  city: 'Lisbon',
  type: 'community',
  latitude: LISBON.latitude,
  longitude: LISBON.longitude,
} satisfies SpaceLike;

describe('spaces list model', () => {
  it('reads distances of thousands of km plainly: "Berlin · 9,000 km away"', () => {
    expect(distanceLabel(1.81)).toBe('1.8 km away');
    expect(distanceLabel(0.18)).toBe('180 m away');
    expect(distanceLabel(0.004)).toBe('10 m away');
    expect(distanceLabel(9.42)).toBe('9.4 km away');
    expect(distanceLabel(8996)).toBe('8,996 km away');
    expect(distanceLabel(8999.6)).toBe('9,000 km away');

    // Berlin to Sydney is about 16,000 km; the label is a whole number.
    expect(distanceLabel(kmBetween(BERLIN, SYDNEY))).toMatch(/km away$/);
    expect(distanceLabel(kmBetween(BERLIN, SYDNEY))).toContain(',');
  });

  it('names the kind of space in plain words', () => {
    expect(spaceTypeLabel('venue')).toBe('Venue');
    expect(spaceTypeLabel('COMMUNITY')).toBe('Community');
    expect(spaceTypeLabel('gear')).toBe('Gear');
    expect(spaceTypeLabel('talent')).toBe('Talent');
    expect(spaceTypeLabel('music')).toBe('Music');
    expect(spaceTypeLabel(undefined)).toBe('Space');
  });

  it('puts the city above the card, or the address when there is no city', () => {
    expect(spacePlaceLine(koma)).toBe('Berlin');
    expect(spacePlaceLine({ id: 'x', name: 'X', address: '12 Somewhere Road', city: '  ' })).toBe(
      '12 Somewhere Road'
    );
    expect(spacePlaceLine({ id: 'x', name: 'X' })).toBe('');
    // Curated places keep the postal code in the city field: show the city name only.
    expect(spacePlaceLine({ id: 'x', name: 'X', city: '10999 Berlin' })).toBe('Berlin');
    expect(displayCity('12435 Berlin')).toBe('Berlin');
    expect(displayCity('Lisbon')).toBe('Lisbon');
  });

  it('counts two Berlin spaces with different postal codes as the same city', () => {
    const a = { ...koma, id: 'a', city: '10999 Berlin' };
    const b = { ...koma, id: 'b', city: '12435 Berlin', latitude: 52.494, longitude: 13.446 };
    const far = { ...lisbon };
    const cards = buildSpaceCards([a, b, far], BERLIN);
    expect(cards.filter((c) => c.inCity).map((c) => c.space.id).sort()).toEqual(['a', 'b']);
    expect(cards.find((c) => c.space.id === 'loob_lisbon')?.inCity).toBe(false);
    expect(cards[0].meta).toMatch(/^Berlin · /);
  });

  it('sorts nearest first when the position is known, and by name otherwise', () => {
    const withOrigin = buildSpaceCards([koma, lisbon], BERLIN);
    expect(withOrigin.map((c) => c.space.id)).toEqual(['loob_komma', 'loob_lisbon']);
    expect(withOrigin[0].meta).toBe(
      `Berlin · ${distanceLabel(kmBetween(BERLIN, koma))}`
    );
    expect(withOrigin[0].meta).toContain('Berlin · ');
    expect(withOrigin[1].meta).toMatch(/^Lisbon · [\d,]+(\.\d)? km away$/);

    const withoutOrigin = buildSpaceCards([koma, lisbon], null);
    expect(withoutOrigin.map((c) => c.space.id)).toEqual(['loob_komma', 'loob_lisbon']);
    expect(withoutOrigin[0].meta).toBe('Berlin');
    expect(withoutOrigin[0].km).toBeNull();
    // No position, no local claim: "Show on the map" is not offered.
    expect(withoutOrigin.every((c) => !c.inCity)).toBe(true);
  });

  it('offers "Show on the map" only for a space in the person\'s city', () => {
    const cards = buildSpaceCards([koma, lisbon], BERLIN);
    expect(cards.find((c) => c.space.id === 'loob_komma')?.inCity).toBe(true);
    expect(cards.find((c) => c.space.id === 'loob_lisbon')?.inCity).toBe(false);

    // Far from every named space: nothing claims to be local.
    const far = buildSpaceCards([koma, lisbon], SYDNEY);
    expect(far.every((c) => !c.inCity)).toBe(true);
    expect(far[0].space.id).toBeTruthy();
  });

  it('infers the person\'s city from the nearest named space only when it is close', () => {
    expect(personCity([koma, lisbon], BERLIN)).toBe('berlin');
    // Standing in Lisbon, the nearest named space is Lisbon itself.
    expect(personCity([koma, lisbon], LISBON)).toBe('lisbon');
    // Nowhere near: no city.
    expect(personCity([koma], LISBON)).toBeNull();
    expect(personCity([koma], null)).toBeNull();
  });

  it('does not trust the default city the public address adds', () => {
    // formatLoobricateAddress fills in "Berlin" when a row has no city, so the
    // public `address` of a Lisbon space can end in ", Berlin". That must not
    // make it look local.
    const lisbonRow: SpaceLike = {
      id: 'loob_lisbon_row',
      name: 'Lisbon Bike Kitchen',
      city: '',
      addressLine1: 'Lisbon, Portugal',
      address: 'Lisbon, Portugal, Berlin',
      latitude: 38.7223,
      longitude: -9.1393,
      type: 'community',
    };
    const cards = buildSpaceCards([koma, lisbonRow], BERLIN);
    const row = cards.find((c) => c.space.id === 'loob_lisbon_row');
    expect(row?.inCity).toBe(false);
    expect(row?.meta).toMatch(/^Lisbon, Portugal · [\d,]+ km away$/);
  });

  it('keeps spaces without coordinates, just without a distance', () => {
    const noCoords: SpaceLike = { id: 'loob_none', name: 'Nowhere', city: 'Berlin', type: 'gear' };
    const cards = buildSpaceCards([noCoords, koma], BERLIN);
    const none = cards.find((c) => c.space.id === 'loob_none');
    expect(none?.km).toBeNull();
    expect(none?.meta).toBe('Berlin');
    // With a known position, located spaces come before unlocated ones.
    expect(cards[0].space.id).toBe('loob_komma');
  });
});
