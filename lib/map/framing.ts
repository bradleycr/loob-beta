// Framing the map so saved places are actually on screen.
//
// With no location fix the map has no "you are here" to sit on, so it opens on
// the saved places instead: take the places nearest the anchor (the first saved
// place), fit them into the part of the map the person can actually see, and
// report the centre and zoom that puts them there. Everything is plain maths so
// it can be tested without a browser.

import { validPoint } from "../mapFallback";

export type FramingPoint = { lng: number; lat: number };

export type Viewport = { width: number; height: number };

export type Insets = { top: number; right: number; bottom: number; left: number };

export type Framing = { lng: number; lat: number; zoom: number };

/** MapLibre world size in pixels at zoom 0 for the tile scheme the app uses. */
const WORLD_PX = 512;

function worldX(lng: number): number {
  return (lng + 180) / 360;
}

function worldY(lat: number): number {
  const clamped = Math.max(Math.min(lat, 85.05112878), -85.05112878);
  const s = Math.sin((clamped * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
}

function lngFromWorld(x: number): number {
  return x * 360 - 180;
}

function latFromWorld(y: number): number {
  return (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
}

export function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * A place is usable on the map only when both numbers look like a real fix.
 * (0, 0) is the ocean off Africa and means "no coordinates were saved".
 */
export function usablePoint(lng: unknown, lat: unknown): FramingPoint | null {
  const point = validPoint(lng, lat);
  if (!point) return null;
  if (point.lng === 0 && point.lat === 0) return null;
  return point;
}

type PlaceLike = { latitude: number; longitude: number };

function toPoint(place: PlaceLike): FramingPoint | null {
  return usablePoint(place.longitude, place.latitude);
}

/**
 * The places to frame: the ones nearest the anchor, keeping the group local.
 * Without an anchor the saved order is kept.
 */
export function placesToFrame<T extends PlaceLike>(
  places: T[],
  anchor: FramingPoint | null,
  limits: { maxPlaces?: number; maxKm?: number } = {}
): T[] {
  const maxPlaces = limits.maxPlaces ?? 6;
  const maxKm = limits.maxKm ?? 50;
  const usable = places.filter((place) => toPoint(place) !== null);
  if (!anchor) return usable.slice(0, maxPlaces);
  return usable
    .map((place) => {
      const p = toPoint(place)!;
      return { place, m: haversineM(anchor.lat, anchor.lng, p.lat, p.lng) };
    })
    .filter((entry) => entry.m <= maxKm * 1000)
    .sort((a, b) => a.m - b.m)
    .slice(0, maxPlaces)
    .map((entry) => entry.place);
}

/**
 * Centre and zoom that fit every point inside the visible rectangle (the map
 * minus the HUD insets), so nothing sits under the header or the bottom panel.
 */
export function frameForPoints(
  points: FramingPoint[],
  viewport: Viewport,
  insets: Insets,
  zoomLimits: { min?: number; max?: number } = {}
): Framing | null {
  const usable = points.filter((p) => Number.isFinite(p.lng) && Number.isFinite(p.lat));
  if (usable.length === 0) return null;
  const width = Math.max(viewport.width, 1);
  const height = Math.max(viewport.height, 1);
  const minZoom = zoomLimits.min ?? 10.5;
  const maxZoom = zoomLimits.max ?? 15.6;

  const left = Math.max(insets.left, 0);
  const right = Math.max(insets.right, 0);
  const top = Math.max(insets.top, 0);
  const bottom = Math.max(insets.bottom, 0);
  // The visible box may be squeezed on small phones by a tall bottom panel:
  // use the real strip that is left (with a small floor) so the places land in
  // it rather than in a bigger box the panel would cover.
  const visW = Math.max(width - left - right, Math.min(width, 96));
  const visH = Math.max(height - top - bottom, Math.min(height, 40));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of usable) {
    const x = worldX(p.lng);
    const y = worldY(p.lat);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const zoomFor = (span: number, pixels: number) =>
    span <= 1e-12 ? Infinity : Math.log2(pixels / (WORLD_PX * span));
  let zoom = Math.min(zoomFor(spanX, visW), zoomFor(spanY, visH));
  if (!Number.isFinite(zoom)) zoom = maxZoom;
  zoom = Math.min(Math.max(zoom, minZoom), maxZoom);

  // The visible box is not the screen box: shift the camera so the places sit
  // in the middle of the part that is not covered by the HUD.
  const scale = WORLD_PX * 2 ** zoom;
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const offsetX = left + visW / 2 - width / 2;
  const offsetY = top + visH / 2 - height / 2;
  const centreX = midX - offsetX / scale;
  const centreY = midY - offsetY / scale;

  return {
    lng: lngFromWorld(centreX),
    lat: latFromWorld(centreY),
    zoom,
  };
}

/** Convenience: frame the nearest saved places from a list of places. */
export function framePlaces<T extends PlaceLike>(
  places: T[],
  options: {
    anchor?: FramingPoint | null;
    viewport: Viewport;
    insets: Insets;
    maxPlaces?: number;
    maxKm?: number;
    minZoom?: number;
    maxZoom?: number;
  }
): Framing | null {
  const chosen = placesToFrame(places, options.anchor ?? null, {
    maxPlaces: options.maxPlaces,
    maxKm: options.maxKm,
  });
  const points = chosen
    .map((place) => toPoint(place))
    .filter((p): p is FramingPoint => p !== null);
  return frameForPoints(points, options.viewport, options.insets, {
    min: options.minZoom,
    max: options.maxZoom,
  });
}
