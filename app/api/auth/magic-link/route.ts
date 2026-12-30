import { NextRequest, NextResponse, after } from 'next/server';
import { createHash, randomBytes, randomInt } from 'crypto';
import { getCollection } from '@/lib/astradb';
import { getRequestOrigin } from '@/lib/auth';
import { safeNextPath } from '@/lib/signInReturn';
import {
  sendEmail,
  magicLinkEmailTemplate,
  magicLinkEmailText,
  MAGIC_LINK_EMAIL_SUBJECT,
} from '@/lib/emailUtils';

/**
 * POST /api/auth/magic-link  { email }
 *
 * Modern, password-free way in: we email a one-time sign-in link. If no account exists for the
 * address we create a passwordless one on the spot, so "sign up" and "sign in" are the same step.
 * The response is always the same generic message (no account enumeration).
 *
 * In development (NODE_ENV !== 'production') the response also carries `devLink` so the flow can
 * be tested locally without reading the inbox. Production never includes it.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_TTL_MINUTES = 15;
// How long the sign-in request waits for the mail provider before replying.
// The send keeps going in the background (see after() below); this only
// bounds the time the person stares at the button.
const MAGIC_LINK_EMAIL_WAIT_MS = 400;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 12;

type RateBucket = { count: number; resetAt: number };
const rateBuckets: Map<string, RateBucket> =
  ((globalThis as any).__loobMagicLinkRateBuckets ??= new Map());

/** Per-IP + email burst limit, mirroring foresight-matchmaker's request-link guard. */
function rateLimit(key: string): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { ok: true };
  }
  if (bucket.count >= RATE_LIMIT_MAX) {
    return { ok: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  bucket.count += 1;
  return { ok: true };
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

async function derivePseudonym(collection: any, email: string): Promise<string> {
  let base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  if (base.length < 3) base = `loob${base}`;
  let candidate = base;
  for (let i = 0; i < 25; i++) {
    const taken = await collection.findOne({ pseudonym: candidate, dataType: 'userAccount' });
    if (!taken) return candidate;
    candidate = `${base}${Math.floor(10 + Math.random() * 89)}`;
  }
  return `${base}${Date.now().toString(36).slice(-4)}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = (body?.email || '').toString().trim().toLowerCase();
    // Where to come back to after signing in (a checked in-app path such as
    // /place/ID). Stored with the token so the emailed link carries no address
    // a person could tamper with; anything unrecognised falls back to the map.
    const nextPath = safeNextPath(body?.next);

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { error: 'Enter a valid email address.', code: 'invalid_email' },
        { status: 400 }
      );
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    const limited = rateLimit(`magic-link:${ip}:${email}`);
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many sign-in requests. Try again in a few minutes.', code: 'rate_limited' },
        { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
      );
    }

    const collection = await getCollection('usersandloobricates');
    let user = await collection.findOne({ email, dataType: 'userAccount' });

    // First time we see this email: create a passwordless account right here.
    if (!user) {
      const pseudonym = await derivePseudonym(collection, email);
      const now = new Date().toISOString();
      const insert = await collection.insertOne({
        pseudonym,
        displayPseudonym: pseudonym,
        email,
        phone: null,
        // no `password` field: Loob accounts are passwordless and enter by email link
        dataType: 'userAccount',
        createdAt: now,
        updatedAt: now,
        connectedLoobricates: [],
        discoveredCompanions: [],
        hasChosenCompanion: false,
        activeCompanion: null,
        settings: { notifications: true, privacy: 'public', theme: 'light' },
      });
      user = await collection.findOne({ _id: insert.insertedId, dataType: 'userAccount' });
      if (!user) {
        return NextResponse.json({ error: 'Could not create your account. Try again.' }, { status: 500 });
      }
    }

    const token = randomBytes(32).toString('hex');
    // Short code for the browser you are actually using. Email clients often open
    // links in an in-app webview whose cookies never reach Safari or Chrome.
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000).toISOString();

    await collection.updateOne(
      { _id: user._id },
      {
        $set: {
          magicTokenHash: hashToken(token),
          magicTokenExpiresAt: expiresAt,
          magicCodeHash: hashToken(code),
          magicCodeExpiresAt: expiresAt,
          magicCodeAttempts: 0,
          // Only a checked in-app path is ever stored as the return target.
          ...(nextPath ? { magicNextPath: nextPath } : {}),
          updatedAt: new Date().toISOString(),
        },
        ...(nextPath ? {} : { $unset: { magicNextPath: '' } }),
      }
    );

    const origin = getRequestOrigin(request);
    const signInUrl = `${origin}/api/auth/magic-link/verify?token=${token}`;

    // Never make the person wait on the mail provider. The send can take several
    // seconds (and longer when it retries), so we wait at most a moment for it
    // and let it finish in the background. Fast, definite failures are still
    // reported straight away; slow ones are logged and land in the inbox after.
    let delivery: 'email' | 'failed' | 'pending' = 'email';
    const username = user.displayPseudonym || user.pseudonym || 'friend';
    const emailDone = sendEmail({
      to: email,
      subject: MAGIC_LINK_EMAIL_SUBJECT,
      html: magicLinkEmailTemplate(username, signInUrl, code),
      text: magicLinkEmailText(username, signInUrl, code),
    })
      .then(() => {
        delivery = 'email';
      })
      .catch((err) => {
        delivery = 'failed';
        console.error('[magic-link] email delivery failed:', err);
      });
    const answeredFast = await Promise.race([
      emailDone.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), MAGIC_LINK_EMAIL_WAIT_MS)),
    ]);
    const deliveryState = () => delivery;
    if (!answeredFast) {
      delivery = 'pending';
      // Next keeps the function alive for the rest of the send after we reply.
      after(async () => {
        await emailDone;
      });
    } else if (deliveryState() === 'failed' && process.env.NODE_ENV === 'production') {
      // A failed delivery must not silently pretend it worked.
      return NextResponse.json(
        { error: 'We could not send the sign-in email. Please try again in a moment.', code: 'email_failed' },
        { status: 502 }
      );
    }

    const response: Record<string, any> = {
      success: true,
      message: `Check your inbox. We sent a sign-in link and code to ${email}.`,
      delivery,
    };
    if (process.env.NODE_ENV !== 'production') {
      // Dev convenience only: lets local tests / QA complete the flow without inbox access.
      response.devLink = signInUrl;
      response.devCode = code;
    }
    return NextResponse.json(response);
  } catch (error) {
    console.error('Error in /api/auth/magic-link:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
