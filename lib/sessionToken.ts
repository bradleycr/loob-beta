import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Signed-session-token helpers.
 *
 * A session cookie is `<base64url(JSON)>.<base64url(HMAC-SHA256)>`, keyed by
 * `SESSION_SECRET`. The signature stops anyone from minting a session by hand
 * from a userId alone.
 *
 * Cookies issued before signing existed are bare JSON (`{"userId":...}`).
 * They are still accepted for a transition window — long enough for every live
 * browser to hit the app once and get re-issued a signed cookie, short enough
 * that an attacker cannot keep forging them forever:
 *
 *   - an unsigned cookie is only read while `now < LEGACY_UNSIGNED_CUTOFF`
 *     (overridable with `SESSION_UNSIGNED_CUTOFF=<ISO date>`);
 *   - the first authenticated read re-issues the cookie signed
 *     (see `/api/auth/session` and `setSessionCookie` callers).
 *
 * If `SESSION_SECRET` is missing or shorter than 32 chars:
 *   - in production (`NODE_ENV=production` / `VERCEL_ENV=production`) the module
 *     FAILS CLOSED: issuing a cookie throws and unsigned cookies are refused, so
 *     a dropped env var cannot silently reopen the forgery hole;
 *   - in local dev and tests it falls back to the old unsigned format and warns
 *     once, so a fresh checkout still runs.
 * `sessionSigningStatus()` exposes which mode the process is in.
 */

export const MIN_SECRET_LENGTH = 32;

/** Default last moment an unsigned (legacy) cookie is honoured: 30 days after signing shipped (2026-12-21). */
export const LEGACY_UNSIGNED_CUTOFF_DEFAULT = '2027-01-20T00:00:00Z';

let warnedAboutMissingSecret = false;

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
}

export function getSessionSecret(): string | null {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret && secret.length >= MIN_SECRET_LENGTH) return secret;
  if (!warnedAboutMissingSecret) {
    warnedAboutMissingSecret = true;
    console.warn(
      `[sessionToken] SESSION_SECRET is missing or shorter than ${MIN_SECRET_LENGTH} chars, so session cookies are unsigned. Set it in the environment.`
    );
  }
  return null;
}

/** Exposed for tests: forget the one-time missing-secret warning. */
export function resetSessionTokenWarnings(): void {
  warnedAboutMissingSecret = false;
}

export type SessionSigningMode = 'signed' | 'unsigned-dev-fallback' | 'unsigned-refused';

/** Public snapshot of signing state for health/status responses (never includes the secret). */
export function sessionSigningStatus(): {
  configured: boolean;
  mode: SessionSigningMode;
  legacyUnsignedCutoff: string;
} {
  const secret = process.env.SESSION_SECRET?.trim();
  const configured = !!secret && secret.length >= MIN_SECRET_LENGTH;
  return {
    configured,
    mode: configured ? 'signed' : isProductionRuntime() ? 'unsigned-refused' : 'unsigned-dev-fallback',
    legacyUnsignedCutoff: new Date(legacyUnsignedCutoff()).toISOString(),
  };
}

export function legacyUnsignedCutoff(): number {
  const raw = process.env.SESSION_UNSIGNED_CUTOFF?.trim() || LEGACY_UNSIGNED_CUTOFF_DEFAULT;
  const at = new Date(raw).getTime();
  return Number.isFinite(at) ? at : new Date(LEGACY_UNSIGNED_CUTOFF_DEFAULT).getTime();
}

function b64url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromB64url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

function signatureFor(payloadPart: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(payloadPart).digest();
}

/**
 * Serialise a session into the cookie value.
 * Signs when `SESSION_SECRET` is configured; otherwise emits the legacy bare JSON.
 */
export function createSessionToken(session: object, now: number = Date.now()): string {
  const secret = getSessionSecret();
  const json = JSON.stringify(session);
  if (!secret) {
    if (isProductionRuntime()) {
      throw new Error('SESSION_SECRET is not configured; refusing to issue an unsigned session cookie in production.');
    }
    return json;
  }
  const payloadPart = b64url(json);
  return `${payloadPart}.${b64url(signatureFor(payloadPart, secret))}`;
}

export interface ParsedSessionToken<T = Record<string, unknown>> {
  session: T;
  /** True when the cookie was an unsigned legacy token (accepted during transition only). */
  legacy: boolean;
}

/** Name of the signed session cookie shared by browser routes and request auth. */
export const SESSION_COOKIE_NAME = 'loob_session';

/**
 * Read and validate a session cookie value.
 * Returns null when the token is malformed, tampered, or a legacy unsigned token past its cutoff.
 */
export function readSessionToken<T = Record<string, unknown>>(
  token: string | null | undefined,
  now: number = Date.now()
): ParsedSessionToken<T> | null {
  if (!token) return null;
  const value = token.trim();
  if (!value) return null;

  // Legacy format: the raw JSON object.
  if (value.startsWith('{')) {
    // Production without a secret accepts nothing at all (fail closed).
    if (isProductionRuntime() && !getSessionSecret()) return null;
    if (now >= legacyUnsignedCutoff()) return null;
    try {
      const session = JSON.parse(value) as T;
      return { session, legacy: true };
    } catch {
      return null;
    }
  }

  const dot = value.lastIndexOf('.');
  if (dot <= 0 || dot === value.length - 1) return null;

  const payloadPart = value.slice(0, dot);
  const provided = fromB64url(value.slice(dot + 1));
  const secret = getSessionSecret();

  // Signed tokens can only be checked with a secret; without one there is nothing to trust.
  if (!secret) return null;

  const expected = signatureFor(payloadPart, secret);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return null;
  }

  try {
    const session = JSON.parse(fromB64url(payloadPart).toString('utf8')) as T;
    if (!session || typeof session !== 'object') return null;
    return { session, legacy: false };
  } catch {
    return null;
  }
}
