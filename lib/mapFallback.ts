// Where to stand when there is no live location fix and nobody chose a place:
// the first saved Loobricate with usable coordinates, so the map always opens
// on real streets instead of an empty world view.

export interface FallbackCentre {
  lng: number;
  lat: number;
}

function coord(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function validPoint(
  longitude: unknown,
  latitude: unknown
): FallbackCentre | null {
  const lng = coord(longitude);
  const lat = coord(latitude);
  if (lng === null || lat === null) return null;
  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return null;
  return { lng, lat };
}

export function fallbackMapCentre(
  places: Array<{ longitude?: unknown; latitude?: unknown }>
): FallbackCentre | null {
  for (const place of places) {
    const point = validPoint(place?.longitude, place?.latitude);
    if (point) return point;
  }
  return null;
}
