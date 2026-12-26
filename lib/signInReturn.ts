// Where a person lands after signing in from a link they were sent to.
//
// A shared place link (/place/ID) signed out shows the place and one way in.
// After signing in — by opening the emailed link in the same browser or by
// typing the code — the person must come back to that place. The return target
// is a path, never a full address: anything that could send the browser to
// another site is refused, and only the app's own places are accepted.

import { urlForPlace } from './viewPaths';

/** In-app screens a sign-in may return to (path only — query and hash are dropped). */
const EXACT_PATHS = ['/', '/map', '/loobrary', '/chat', '/profile'];
const PLACE_PATH = /^\/place\/[^/\s]+$/;

// Browsers treat a backslash like a slash, so `/\evil.com` leaves the site just
// as `//evil.com` does. Control characters can hide a second line in a header,
// and a space is never part of an app path (it would be encoded or dropped).
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\\\s\u0000-\u001f\u007f]/;

/**
 * Accept only a checked in-app path. Anything else — an absolute URL, a
 * protocol-relative address, a backslash trick, a different route — yields null
 * so the caller falls back to the app's own default landing (the map at `/`).
 */
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) return null;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (UNSAFE.test(trimmed)) return null;
  // No scheme may appear before the path starts (defence in depth: startsWith
  // '/' already rules out `http:` and `javascript:`).
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;

  let url: URL;
  try {
    url = new URL(trimmed, 'https://loob.local');
  } catch {
    return null;
  }
  // The base must be untouched: same origin, no credentials, no host change.
  if (url.origin !== 'https://loob.local') return null;
  if (url.username || url.password) return null;

  const pathname = url.pathname;
  if (EXACT_PATHS.includes(pathname)) return pathname;
  if (PLACE_PATH.test(pathname)) return pathname;
  return null;
}

/** The checked path for a place's own page, used as the sign-in return target. */
export function nextPathForPlace(placeId: string): string | null {
  const id = String(placeId || '').trim();
  if (!id) return null;
  return safeNextPath(urlForPlace(id));
}

/** Safe in-app path or the map (`/`), which is where everyone lands after signing in. */
export function nextPathOrHome(raw: unknown): string {
  return safeNextPath(raw) || '/';
}
