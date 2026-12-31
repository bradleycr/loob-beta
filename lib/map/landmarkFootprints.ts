import Pbf from "pbf";
import { VectorTile } from "@mapbox/vector-tile";

/**
 * Landmark footprints come from the same OpenFreeMap vector tiles the map
 * draws its 3D buildings from. We look up the building under the place's
 * address point so the map can stand a highlight on the real block.
 */

export type LandmarkFootprint = {
  id: string;
  /**
   * Outer ring and any holes of the matched building, GeoJSON order. Pushed a
   * little off the original walls so the map's own building never z-fights
   * through the landmark's sides.
   */
  coordinates: number[][][];
  /** Slightly wider footprint used for the lit rooftop cap. */
  crownCoordinates: number[][][];
  /** Area-weighted centre of the footprint, [lng, lat]. */
  center: [number, number];
  /** Building height in metres from the tile, when present. */
  height: number;
  matched: "contains" | "nearby";
};

type TileJson = {
  tiles?: string[];
  maxzoom?: number;
};

type Ring = number[][];

const TILEJSON_URL = "https://tiles.openfreemap.org/planet";
const FALLBACK_TEMPLATE = "https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf";
const FOOTPRINT_ZOOM = 14;
const NEARBY_LIMIT_M = 24;
// The basemap draws its own extrusion from the same footprint. A landmark
// shell drawn exactly on those walls z-fights into stripes, so the body is
// inflated off the building and the roof cap overhangs the body a bit more.
const BODY_OFFSET_M = 0.45;
const CROWN_OFFSET_M = 0.9;

let tileJsonPromise: Promise<TileJson | null> | null = null;
const tileCache = new Map<string, Promise<VectorTile | null>>();

function loadTileJson(): Promise<TileJson | null> {
  if (!tileJsonPromise) {
    tileJsonPromise = fetch(TILEJSON_URL)
      .then((res) => (res.ok ? (res.json() as Promise<TileJson>) : null))
      .catch(() => null);
  }
  return tileJsonPromise;
}

function tileUrl(template: string, z: number, x: number, y: number): string {
  return template
    .replace("{z}", String(z))
    .replace("{x}", String(x))
    .replace("{y}", String(y));
}

function loadTile(template: string, z: number, x: number, y: number): Promise<VectorTile | null> {
  const url = tileUrl(template, z, x, y);
  const cached = tileCache.get(url);
  if (cached) return cached;
  const request = fetch(url)
    .then(async (res) => {
      if (!res.ok) return null;
      const buffer = await res.arrayBuffer();
      return new VectorTile(new Pbf(new Uint8Array(buffer)));
    })
    .catch(() => null);
  tileCache.set(url, request);
  return request;
}

/** Slippy-map tile index for a lng/lat at a zoom. */
export function lngLatToTile(lng: number, lat: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { x, y };
}

function pointInRing(point: [number, number], ring: Ring): boolean {
  const [px, py] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersects =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Outer ring contains the point and no hole does. */
export function polygonContainsPoint(point: [number, number], rings: Ring[]): boolean {
  if (rings.length === 0 || !pointInRing(point, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(point, rings[i])) return false;
  }
  return true;
}

function ringArea(ring: Ring): number {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return area / 2;
}

/** Area-weighted centroid of a ring, falling back to the vertex average. */
export function ringCentroid(ring: Ring): [number, number] {
  const area = ringArea(ring);
  if (Math.abs(area) < 1e-14) {
    let sx = 0;
    let sy = 0;
    for (const p of ring) {
      sx += p[0];
      sy += p[1];
    }
    return [sx / ring.length, sy / ring.length];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    cx += (ring[j][0] + ring[i][0]) * cross;
    cy += (ring[j][1] + ring[i][1]) * cross;
  }
  return [cx / (6 * area), cy / (6 * area)];
}

function segmentDistanceMeters(
  point: [number, number],
  a: number[],
  b: number[],
  metersPerLng: number,
  metersPerLat: number
): number {
  const px = point[0] * metersPerLng;
  const py = point[1] * metersPerLat;
  const ax = a[0] * metersPerLng;
  const ay = a[1] * metersPerLat;
  const bx = b[0] * metersPerLng;
  const by = b[1] * metersPerLat;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const nx = ax + t * dx;
  const ny = ay + t * dy;
  return Math.hypot(px - nx, py - ny);
}

function distanceToRingMeters(point: [number, number], ring: Ring): number {
  const metersPerLng = 111320 * Math.cos((point[1] * Math.PI) / 180);
  const metersPerLat = 110540;
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    best = Math.min(best, segmentDistanceMeters(point, ring[j], ring[i], metersPerLng, metersPerLat));
  }
  return best;
}

/**
 * Inflate a polygon by a fixed distance in metres: the outer ring grows
 * outwards and courtyard holes shrink, so the shell covers the basemap
 * building's walls without changing its street outline by more than a few
 * decimetres. Works on concave buildings and multipolygons, unlike scaling
 * around a centre point.
 */
export function offsetLandmarkRings(rings: Ring[], distanceMeters: number): number[][][] {
  if (rings.length === 0 || !Number.isFinite(distanceMeters) || distanceMeters === 0) {
    return rings.map((ring) => ring.map(([lng, lat]) => [lng, lat]));
  }
  const latRef = ringCentroid(rings[0])[1];
  const metersPerLng = 111320 * Math.cos((latRef * Math.PI) / 180);
  const metersPerLat = 110540;

  return rings.map((ring, ringIndex) => {
    const closed = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
    const points = closed ? ring.slice(0, -1) : ring.slice();
    const n = points.length;
    if (n < 3) return ring.map(([lng, lat]) => [lng, lat]);
    const area = ringArea(points);
    if (Math.abs(area) < 1e-16) return ring.map(([lng, lat]) => [lng, lat]);

    // Right of travel is outward for a CCW outer ring and inward (shrinking
    // the courtyard) for a CW hole; flip the side for the opposite winding.
    const side = (ringIndex === 0 ? 1 : -1) * (area > 0 ? 1 : -1);
    const edgeNormals: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = points[i];
      const b = points[(i + 1) % n];
      const dx = (b[0] - a[0]) * metersPerLng;
      const dy = (b[1] - a[1]) * metersPerLat;
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) {
        edgeNormals.push([0, 0]);
        continue;
      }
      edgeNormals.push([(side * dy) / len, (-side * dx) / len]);
    }

    const out: Ring = [];
    for (let i = 0; i < n; i++) {
      const n1 = edgeNormals[(i - 1 + n) % n];
      const n2 = edgeNormals[i];
      let nx = n1[0] + n2[0];
      let ny = n1[1] + n2[1];
      const len = Math.hypot(nx, ny);
      if (len < 1e-9) {
        out.push([points[i][0] + (n2[0] * distanceMeters) / metersPerLng, points[i][1] + (n2[1] * distanceMeters) / metersPerLat]);
        continue;
      }
      nx /= len;
      ny /= len;
      // Miter join: longer at sharp corners, clamped so a sliver edge cannot
      // launch a vertex across the block.
      const dot = Math.max(0.35, Math.abs(nx * n2[0] + ny * n2[1]));
      const miter = Math.min(2.2, 1 / dot);
      out.push([
        points[i][0] + (nx * miter * distanceMeters) / metersPerLng,
        points[i][1] + (ny * miter * distanceMeters) / metersPerLat,
      ]);
    }
    if (closed && out.length > 0) out.push([out[0][0], out[0][1]]);
    return out;
  });
}

function featureHeight(properties: Record<string, unknown>): number {
  for (const key of ["render_height", "height"]) {
    const raw = properties[key];
    const value = typeof raw === "number" ? raw : parseFloat(String(raw ?? ""));
    if (Number.isFinite(value) && value > 0) return value;
  }
  return 12;
}

type Candidate = {
  rings: Ring[];
  height: number;
  area: number;
  contains: boolean;
  distance: number;
};

function polygonsOfGeometry(geometry: { type: string; coordinates: unknown }): Ring[][] {
  if (geometry.type === "Polygon") {
    return [geometry.coordinates as Ring[]];
  }
  if (geometry.type === "MultiPolygon") {
    const polys = geometry.coordinates as Ring[][];
    return polys.map((poly) => poly as Ring[]);
  }
  return [];
}

/**
 * Fetch the building footprint under (or nearest to) a lng/lat address point.
 * Returns null when the tile has no usable building.
 */
export async function fetchLandmarkFootprint(
  id: string,
  lng: number,
  lat: number
): Promise<LandmarkFootprint | null> {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  const tileJson = await loadTileJson();
  const template = tileJson?.tiles?.[0] ?? FALLBACK_TEMPLATE;
  const z = Math.min(FOOTPRINT_ZOOM, tileJson?.maxzoom ?? FOOTPRINT_ZOOM);
  const { x, y } = lngLatToTile(lng, lat, z);
  const tile = await loadTile(template, z, x, y);
  const layer = tile?.layers?.building;
  if (!tile || !layer) return null;

  const point: [number, number] = [lng, lat];
  let best: Candidate | null = null;
  let nearest: Candidate | null = null;

  for (let i = 0; i < layer.length; i++) {
    const feature = layer.feature(i);
    let geometry: { type: string; coordinates: unknown };
    try {
      geometry = feature.toGeoJSON(x, y, z).geometry as {
        type: string;
        coordinates: unknown;
      };
    } catch {
      continue;
    }
    const height = featureHeight(feature.properties as Record<string, unknown>);
    for (const rings of polygonsOfGeometry(geometry)) {
      if (!rings.length || !rings[0]?.length) continue;
      const area = Math.abs(ringArea(rings[0]));
      if (!Number.isFinite(area) || area <= 0) continue;
      const contains = polygonContainsPoint(point, rings);
      if (contains) {
        if (!best || area < best.area) {
          best = { rings, height, area, contains: true, distance: 0 };
        }
        continue;
      }
      const distance = distanceToRingMeters(point, rings[0]);
      if (distance <= NEARBY_LIMIT_M) {
        if (!nearest || distance < nearest.distance) {
          nearest = { rings, height, area, contains: false, distance };
        }
      }
    }
  }

  const match = best ?? nearest;
  if (!match) return null;
  const center = ringCentroid(match.rings[0]);
  if (!Number.isFinite(center[0]) || !Number.isFinite(center[1])) return null;
  return {
    id,
    coordinates: offsetLandmarkRings(match.rings, BODY_OFFSET_M),
    crownCoordinates: offsetLandmarkRings(match.rings, CROWN_OFFSET_M),
    center,
    height: match.height,
    matched: match.contains ? "contains" : "nearby",
  };
}
