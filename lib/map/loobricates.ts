// Public shape of a Loobricate on the Map ("Look around").
//
// The map only ever needs these fields. Anything else on the stored document
// (emails, admins, members, private fields) must never leave the server.

import { haversineM } from './framing';

export type MapLoobricateType = 'community' | 'venue' | 'gear' | 'talent';

/**
 * The one radius that decides what "in your city" means on the map. With a
 * known location, only spaces within this distance are drawn, listed, framed
 * or counted: a place 9,000 km away is not part of the view around you.
 */
export const CITY_RADIUS_M = 40_000;

export type MapPoint = { lat: number; lng: number };

type PlaceCoords = { latitude: number; longitude: number };

/** Distance in metres between the viewer and a saved place. */
export function cityDistanceM(place: PlaceCoords, at: MapPoint): number {
  return haversineM(at.lat, at.lng, place.latitude, place.longitude);
}

/** True when the place is inside the viewer's city for the given radius. */
export function isInCity(place: PlaceCoords, at: MapPoint, radiusM: number = CITY_RADIUS_M): boolean {
  return cityDistanceM(place, at) <= radiusM;
}

/** True when the place is known to be outside the viewer's city. */
export function isOutOfCity(place: PlaceCoords, at: MapPoint, radiusM: number = CITY_RADIUS_M): boolean {
  return !isInCity(place, at, radiusM);
}

/**
 * The places that belong on the map screen for this viewer: only those within
 * CITY_RADIUS_M of a known location. With no location the map is a look-around
 * map and every saved space is kept.
 */
export function placesInCity<T extends PlaceCoords>(
  places: T[],
  at: MapPoint | null | undefined,
  radiusM: number = CITY_RADIUS_M
): T[] {
  if (!at) return places;
  return places.filter((place) => isInCity(place, at, radiusM));
}

/**
 * Automatic pictures Loob generates for a space (the initials avatar SVG) are
 * not uploads: they must never win over the pixel-art SpaceIcon. Generated
 * avatars are inline SVG data URIs or the stored `loobricate-<digest>.svg`
 * under the `loobricates/` prefix; a person's own upload is never an SVG.
 */
export function isGeneratedPlaceImage(url: unknown, path?: unknown): boolean {
  for (const value of [url, path]) {
    if (typeof value !== 'string') continue;
    const raw = value.trim();
    if (!raw) continue;
    if (/^data:image\/svg\+xml/i.test(raw)) return true;
    let text = raw;
    try {
      text = decodeURIComponent(raw);
    } catch {
      // Keep the raw string; the patterns below still work on it.
    }
    // Storage names generated avatars `<hash>-loobricate-<digest>.svg` and the
    // generator writes `loobricate-<digest>.svg`; both end like this.
    if (/loobricate-[0-9a-f]{6,}\.svg(?:[?#].*)?$/i.test(text)) return true;
  }
  return false;
}

/** A picture a person uploaded for their own space: the only kind that wins. */
export function isUploadedPlaceImage(url: unknown, path?: unknown): boolean {
  if (typeof url !== 'string' || !url.trim()) return false;
  return !isGeneratedPlaceImage(url, path);
}

export type MapLoobricate = {
  id: string;
  name: string;
  type: MapLoobricateType;
  /** Short, plain-text description for the unlock card. */
  description: string;
  image: string | null;
  latitude: number;
  longitude: number;
  /** Human label for the saved place, if there is one. */
  locationLabel: string;
  joinPolicy: 'open' | 'invite';
};

/** How close you must be to a Loobricate landmark to unlock it. */
export const LOOBRICATE_UNLOCK_RADIUS_M = 100;

const MAX_DESCRIPTION = 160;
const TYPES: MapLoobricateType[] = ['community', 'venue', 'gear', 'talent'];

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function isRealCoordinate(lat: number | null, lng: number | null): boolean {
  if (lat === null || lng === null) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  // Null island is what a missing/zeroed fix looks like: never a real place.
  if (lat === 0 && lng === 0) return false;
  return true;
}

/**
 * Read saved coordinates from a Loobricate document.
 *
 * Creation (`createLoobricate`) stores `latitude` and `longitude` as top-level
 * numbers beside a plain-string `location` label. Older rows (and the Loobrary
 * community mirror) may carry `location: { lat, lng }`, and a legacy GeoJSON
 * `location.coordinates` is `[longitude, latitude]` — the opposite order from
 * what this used to assume. No saved coordinates means: not on the map.
 */
export function readSavedCoordinates(doc: any): { latitude: number; longitude: number; label: string } | null {
  if (!doc || typeof doc !== 'object') return null;
  let lat = asFiniteNumber(doc.latitude);
  let lng = asFiniteNumber(doc.longitude);
  let label = '';
  const loc = doc.location;
  if (typeof loc === 'string') {
    label = loc.trim();
  } else if (loc && typeof loc === 'object') {
    label = String(loc.label || loc.address || '').trim();
    if (lat === null) lat = asFiniteNumber(loc.latitude ?? loc.lat);
    if (lng === null) lng = asFiniteNumber(loc.longitude ?? loc.lng);
    if (lat === null || lng === null) {
      const coords = Array.isArray(loc.coordinates) ? loc.coordinates : null;
      if (coords && coords.length >= 2) {
        // GeoJSON order is [longitude, latitude].
        const cLng = asFiniteNumber(coords[0]);
        const cLat = asFiniteNumber(coords[1]);
        if (cLat !== null && cLng !== null) {
          lat = cLat;
          lng = cLng;
        }
      }
    }
  }
  if (!isRealCoordinate(lat, lng)) return null;
  if (!label) {
    label = String(doc.addressLine1 || doc.city || '').trim();
  }
  return { latitude: lat as number, longitude: lng as number, label };
}

export function shortDescription(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (text.length <= MAX_DESCRIPTION) return text;
  return `${text.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…`;
}

export function normalizeMapType(raw: unknown): MapLoobricateType {
  const t = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return (TYPES as string[]).includes(t) ? (t as MapLoobricateType) : 'community';
}

export function loobricateTypeLabel(type: string): string {
  switch (normalizeMapType(type)) {
    case 'venue':
      return 'Venue';
    case 'gear':
      return 'Gear';
    case 'talent':
      return 'Talent';
    default:
      return 'Community';
  }
}

/**
 * Project a stored Loobricate document onto the public map fields.
 * Returns null for anything that is not a named Loobricate with a real saved
 * location — never invent a point for it.
 */
export function toMapLoobricate(doc: any, imageBaseUrl?: string): MapLoobricate | null {
  if (!doc || typeof doc !== 'object') return null;
  const isLoob =
    doc.dataType === 'loobricate' || doc.type === 'Loobricate' || doc.isLoobricate === true;
  if (!isLoob) return null;
  const name = typeof doc.name === 'string' ? doc.name.trim() : '';
  if (!name) return null;
  const coords = readSavedCoordinates(doc);
  if (!coords) return null;
  const id = String(doc._id ?? doc.id ?? '').trim();
  if (!id) return null;

  let image: string | null = null;
  const rawImage = doc.profilePhoto || doc.image || null;
  if (typeof rawImage === 'string' && rawImage.trim()) {
    const trimmed = rawImage.trim();
    image = trimmed.startsWith('http') || trimmed.startsWith('/')
      ? trimmed
      : imageBaseUrl
        ? `${imageBaseUrl.replace(/\/$/, '')}/storage/v1/object/public/entry-photos/${trimmed}`
        : trimmed;
    // An automatic initials picture is not a real photo: send null so the map
    // draws its pixel-art SpaceIcon instead.
    if (isGeneratedPlaceImage(image, doc.profilePhotoPath)) image = null;
  }

  return {
    id,
    name,
    type: normalizeMapType(doc.loobricateType ?? doc.type),
    description: shortDescription(doc.description),
    image,
    latitude: coords.latitude,
    longitude: coords.longitude,
    locationLabel: coords.label,
    joinPolicy: doc.joinPolicy === 'invite' ? 'invite' : 'open',
  };
}
