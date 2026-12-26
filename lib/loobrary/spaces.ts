// The Spaces list in the Loobrary.
//
// A "space" is a Loobricate as a new person reads it: a real place with a
// name, a kind, a city and a shelf. This module is the pure part of the list:
// distance, the place line, the card sort and the type label. Nothing here
// asks the browser for a location; the caller only passes a position it
// already had.

export type SpaceLike = {
  id: string;
  name: string;
  description?: string;
  address?: string;
  addressLine1?: string;
  city?: string;
  type?: string;
  latitude?: number | null;
  longitude?: number | null;
  profilePhoto?: string;
  joinPolicy?: 'open' | 'invite';
  viewerIsMember?: boolean;
};

export type LatLng = { latitude: number; longitude: number };

const EARTH_RADIUS_KM = 6371;
/** How close the nearest named space has to be for its city to be "your city". */
const SAME_CITY_KM = 30;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function hasCoordinates(space: SpaceLike): space is SpaceLike & LatLng {
  return (
    typeof space.latitude === 'number' &&
    typeof space.longitude === 'number' &&
    Number.isFinite(space.latitude) &&
    Number.isFinite(space.longitude) &&
    !(space.latitude === 0 && space.longitude === 0)
  );
}

/** Great-circle distance in kilometres between two points. */
export function kmBetween(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "180 m away", "2.4 km away", "9,000 km away". */
export function distanceLabel(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    const metres = Math.max(10, Math.round((km * 1000) / 10) * 10);
    return `${metres} m away`;
  }
  if (km < 9.95) return `${(Math.round(km * 10) / 10).toFixed(1)} km away`;
  return `${Math.round(km).toLocaleString('en-US')} km away`;
}

/** "Community", "Venue", "Gear", "Talent"; an unknown kind keeps its own name. */
export function spaceTypeLabel(raw: unknown): string {
  const t = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  switch (t) {
    case 'venue':
      return 'Venue';
    case 'gear':
      return 'Gear';
    case 'talent':
      return 'Talent';
    case 'community':
      return 'Community';
    case '':
      return 'Space';
    default:
      return t.charAt(0).toUpperCase() + t.slice(1);
  }
}

/** "10999 Berlin" -> "Berlin": a leading postal code is not part of the city name. */
export function displayCity(city: unknown): string {
  return (typeof city === 'string' ? city : '').trim().replace(/^\d{4,5}\s+/, '');
}

/** The place line above a card: the city when there is one, else the street address. */
export function spacePlaceLine(space: SpaceLike): string {
  const city = displayCity(space.city);
  if (city) return city;
  const line1 = (space.addressLine1 || '').trim();
  if (line1) return line1;
  return (space.address || '').trim();
}

function normalizeName(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Every place text a space carries, for matching against the person's city.
 * Only the row's own city and street line count: the public `address` field
 * adds a default city when the row has none, which would make a space in
 * another country look local.
 */
function placeText(space: SpaceLike): string {
  return normalizeName([displayCity(space.city), space.addressLine1 || ''].join(' '));
}

/**
 * The city the person is standing in, inferred from the spaces themselves:
 * the nearest space that names a city, when that space is close by. A person
 * far from every known space has no city here, so nothing claims to be local.
 */
export function personCity(
  spaces: SpaceLike[],
  origin: LatLng | null
): string | null {
  if (!origin) return null;
  let best: { city: string; km: number } | null = null;
  for (const space of spaces) {
    const city = displayCity(space.city);
    if (!city || !hasCoordinates(space)) continue;
    const km = kmBetween(origin, space);
    if (!best || km < best.km) best = { city, km };
  }
  if (!best || best.km > SAME_CITY_KM) return null;
  return normalizeName(best.city);
}

export type SpaceCardModel = {
  space: SpaceLike;
  /** Distance in km when the position is known and the space has coordinates. */
  km: number | null;
  /** "Berlin · 9,000 km away", or just the city / address when no position. */
  meta: string;
  /** True when the space is in the person's city, so "Show on the map" is offered. */
  inCity: boolean;
};

/**
 * Every space, nearest first when a position is known, by name otherwise.
 * The city comes from the space itself (or its address) and the distance is
 * only shown when the caller already had a position.
 */
export function buildSpaceCards(
  spaces: SpaceLike[],
  origin: LatLng | null
): SpaceCardModel[] {
  const city = personCity(spaces, origin);
  const cards = spaces.map((space) => {
    const place = spacePlaceLine(space);
    const km = origin && hasCoordinates(space) ? kmBetween(origin, space) : null;
    const meta = [place, km === null ? '' : distanceLabel(km)]
      .filter(Boolean)
      .join(' · ');
    // A space with no city field can still be local: its street address may
    // name the city ("Kottbusser Damm 1, 10999 Berlin").
    const inCity = Boolean(city && placeText(space).includes(city));
    return { space, km, meta, inCity };
  });
  cards.sort((a, b) => {
    if (a.km !== null && b.km !== null && a.km !== b.km) return a.km - b.km;
    if (a.km !== null && b.km === null) return -1;
    if (a.km === null && b.km !== null) return 1;
    return a.space.name.localeCompare(b.space.name, 'en', { sensitivity: 'base' });
  });
  return cards;
}
