// In-app deep links used by companion chat answers.
//
// A companion writes markdown links such as
//   [Koma back room](/?view=Loobrary&resource=res_9)
//   [Klub Koma](/place/com_koma)
//   [Show me on the map](/map?place=com_koma)
// Older place links (/?view=LoobricateProfile&loobricate=ID) still open the
// same page and settle on its own /place/ID address.
// The chat panel turns a click on those into a custom event so the shell can
// open the Loobricate, the listing or the map focus in one tap, without a page
// reload. Only relative links are treated as in-app; anything else keeps
// opening in a new tab as before.

import { placeIdFromPath, urlForPlace } from './viewPaths';

export const LOOB_OPEN_EVENT = 'loob:open-link';

export type LoobOpenTarget =
  | { kind: 'loobricate'; id: string }
  | { kind: 'resource'; id: string }
  | { kind: 'map'; id: string };

/**
 * Parse a same-app href into a navigation target. Returns null for external
 * URLs, other paths and links without the expected parameters.
 */
export function parseLoobHref(href: string | null | undefined): LoobOpenTarget | null {
  const raw = String(href || '').trim();
  if (!raw.startsWith('/')) return null;
  if (raw.startsWith('//')) return null;
  try {
    const url = new URL(raw, 'https://loob.local');
    // `/map?place=ID` is the map's own address for a chosen place; the old
    // `/?view=Map&place=ID` form still opens it too.
    if (url.pathname === '/map') {
      const placed = url.searchParams.get('place');
      return placed ? { kind: 'map', id: placed } : null;
    }
    // /place/ID is the place page's own address.
    const placePathId = placeIdFromPath(url.pathname);
    if (placePathId) return { kind: 'loobricate', id: placePathId };
    if (url.pathname !== '/') return null;
    const view = url.searchParams.get('view');
    const loobricate = url.searchParams.get('loobricate');
    const resource = url.searchParams.get('resource');
    const place = url.searchParams.get('place');
    if (view === 'LoobricateProfile' && loobricate) return { kind: 'loobricate', id: loobricate };
    if (view === 'Loobrary' && resource) return { kind: 'resource', id: resource };
    if (view === 'Map' && place) return { kind: 'map', id: place };
  } catch {
    return null;
  }
  return null;
}

export function hrefForTarget(target: LoobOpenTarget): string {
  if (target.kind === 'loobricate') return urlForPlace(target.id);
  if (target.kind === 'resource') return `/?view=Loobrary&resource=${encodeURIComponent(target.id)}`;
  return `/map?place=${encodeURIComponent(target.id)}`;
}

/** Fire the in-app open event (no-op outside a browser). */
export function dispatchLoobOpen(target: LoobOpenTarget): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent<LoobOpenTarget>(LOOB_OPEN_EVENT, { detail: target }));
  } catch {
    /* ignore */
  }
}
