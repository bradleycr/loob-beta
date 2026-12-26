import { NextRequest, NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';
import { getCollection } from '@/lib/astradb';
import { createSessionToken } from '@/lib/sessionToken';
import { nextPathOrHome } from '@/lib/signInReturn';
import {
  buildUserSession,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
} from '@/lib/auth';

/**
 * POST /api/auth/magic-link/verify-code  { email, code }
 *
 * Completes sign-in with the six-digit code from the sign-in email. This exists
 * because mail clients open links in an in-app webview whose cookie jar is
 * separate from the browser: a code entered in the real browser sets the
 * 30-day session cookie exactly where the person keeps coming back.
 */
export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ATTEMPTS = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX = 20;
const rateBuckets: Map<string, { count: number; resetAt: number }> =
  ((globalThis as any).__loobMagicCodeRateBuckets ??= new Map());

const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');

function rateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_MAX) return false;
  bucket.count += 1;
  return true;
}

function sameHash(a: string, b: string): boolean {
  try {
    const left = Buffer.from(a, 'hex');
    const right = Buffer.from(b, 'hex');
    return left.length === right.length && timingSafeEqual(left, right);
  } catch {
    return false;
  }
}

const invalid = () =>
  NextResponse.json(
    { error: 'That code did not work. Check the latest email and try again.', code: 'invalid_code' },
    { status: 401 }
  );

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = (body?.email || '').toString().trim().toLowerCase();
    const code = (body?.code || '').toString().replace(/\s+/g, '');
    if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(code)) return invalid();

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    if (!rateLimit(`magic-code:${ip}:${email}`)) {
      return NextResponse.json(
        { error: 'Too many attempts. Wait a few minutes and try again.', code: 'rate_limited' },
        { status: 429 }
      );
    }

    const collection = await getCollection('usersandloobricates');
    const user = await collection.findOne({ email, dataType: 'userAccount' });
    if (!user) return invalid();

    const expiresAt = new Date(user.magicCodeExpiresAt || 0).getTime();
    if (!user.magicCodeHash || !Number.isFinite(expiresAt) || expiresAt < Date.now()) {
      return invalid();
    }

    // Spend an attempt before comparing, in one conditional write, so parallel
    // guesses cannot all read the same counter and slip past the limit.
    const claim = await collection.updateOne(
      { _id: user._id, magicCodeHash: user.magicCodeHash, magicCodeAttempts: { $lt: MAX_ATTEMPTS } },
      { $inc: { magicCodeAttempts: 1 }, $set: { updatedAt: new Date().toISOString() } }
    );
    if (!claim.matchedCount) return invalid();

    if (!sameHash(user.magicCodeHash, hashToken(code))) return invalid();

    // The in-app screen this sign-in started from (checked path only; the map
    // at `/` otherwise), returned so the browser lands back on that place.
    const nextPath = nextPathOrHome(user.magicNextPath);

    // Single use: burn link token and code together.
    await collection.updateOne(
      { _id: user._id },
      {
        $unset: {
          magicTokenHash: '',
          magicTokenExpiresAt: '',
          magicCodeHash: '',
          magicCodeExpiresAt: '',
          magicCodeAttempts: '',
          magicNextPath: '',
          password: '',
          resetToken: '',
          resetTokenExpiry: '',
        },
        $set: { updatedAt: new Date().toISOString() },
      }
    );

    const session = buildUserSession(user);
    const response = NextResponse.json({ ok: true, user: session, next: nextPath });
    response.cookies.set(SESSION_COOKIE_NAME, createSessionToken(session), SESSION_COOKIE_OPTIONS);
    return response;
  } catch (error) {
    console.error('Error in /api/auth/magic-link/verify-code:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
