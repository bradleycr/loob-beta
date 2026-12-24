// Authentication for the Memory Bank API.
//
// Three ways a request can act on memories:
//   1. signed browser session cookie (Memory Bank UI, same-origin hooks)
//   2. a per-user external agent token (`loob_mem_…`, minted in Memory Bank)
//   3. the optional shared ingestion key (LOOB_MEMORY_INGEST_KEY) for trusted
//      server-to-server jobs that name the target user explicitly
//
// A caller can only touch its own memories unless it authenticated with the
// shared service key.

import crypto from 'crypto';
import { getDb } from './db/index';
import { SESSION_COOKIE_NAME, readSessionToken } from './sessionToken';

export const MEMORY_TOKEN_PREFIX = 'loob_mem_';

export type MemoryAuth =
  | { ok: true; via: 'session' | 'token' | 'service'; actorId: string | null; tokenId?: string }
  | { ok: false; status: number; error: string };

interface SessionLike {
  userId?: string;
  isAnonymous?: boolean;
}

function parseCookies(header: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const part of (header || '').split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    const name = part.slice(0, index).trim();
    let value = part.slice(index + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      /* keep raw */
    }
    if (!(name in cookies)) cookies[name] = value;
  }
  return cookies;
}

/** Signed session user id from a raw Request (works without next/headers). */
export function getSessionUserIdFromRequest(request: Request): string | null {
  try {
    const cookieHeader = request.headers.get('cookie') || '';
    const raw = parseCookies(cookieHeader)[SESSION_COOKIE_NAME];
    if (!raw) return null;
    const parsed = readSessionToken<SessionLike>(raw);
    const userId = parsed?.session?.userId;
    if (!userId || typeof userId !== 'string') return null;
    if (parsed?.session?.isAnonymous) return null;
    return userId;
  } catch {
    return null;
  }
}

export function hashMemoryToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function createMemoryToken(): { token: string; prefix: string; hash: string } {
  const bytes = crypto.randomBytes(32);
  const body = bytes.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const token = `${MEMORY_TOKEN_PREFIX}${body}`;
  return {
    token,
    prefix: token.slice(0, MEMORY_TOKEN_PREFIX.length + 8),
    hash: hashMemoryToken(token),
  };
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function requestToken(request: Request): string {
  const authorization = request.headers.get('authorization') || '';
  const bearer = authorization.match(/^Bearer\s+(.+)$/i);
  if (bearer?.[1]?.trim()) return bearer[1].trim();
  const direct = request.headers.get('x-loob-memory-token')?.trim();
  if (direct) return direct;
  const legacy = request.headers.get('x-loob-ingest-key')?.trim();
  if (legacy) return legacy;
  return '';
}

export async function authenticateMemoryRequest(request: Request): Promise<MemoryAuth> {
  const presented = requestToken(request);

  if (presented) {
    const serviceKey = process.env.LOOB_MEMORY_INGEST_KEY;
    if (serviceKey && safeEqual(presented, serviceKey)) {
      return { ok: true, via: 'service', actorId: null };
    }

    try {
      const users = await getDb().collection('usersandloobricates');
      const tokenDoc: any = await users.findOne({
        dataType: 'memoryToken',
        hash: hashMemoryToken(presented),
      });
      if (tokenDoc?.userId) {
        const account = await users.findOne({
          _id: tokenDoc.userId,
          dataType: 'userAccount',
        });
        if (account) {
          return {
            ok: true,
            via: 'token',
            actorId: String(tokenDoc.userId),
            tokenId: String(tokenDoc._id || ''),
          };
        }
      }
    } catch (error) {
      console.error('Memory token lookup failed:', error);
      return { ok: false, status: 503, error: 'Memory authentication is temporarily unavailable' };
    }

    return { ok: false, status: 401, error: 'Invalid or revoked memory token' };
  }

  const sessionUserId = getSessionUserIdFromRequest(request);
  if (sessionUserId) {
    return { ok: true, via: 'session', actorId: sessionUserId };
  }

  return { ok: false, status: 401, error: 'Authentication required' };
}

export function canAccessMemoryUser(auth: MemoryAuth, userId: string | null | undefined): boolean {
  if (!auth.ok) return false;
  if (auth.via === 'service') return true;
  return Boolean(userId && auth.actorId && auth.actorId === userId);
}
