// Public shape of a Loobricate on the Map ("Look around").
//
// The map only ever needs these fields. Anything else on the stored document
// (emails, admins, members, private fields) must never leave the server.

export type MapLoobricateType = 'community' | 'venue' | 'gear' | 'talent';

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
