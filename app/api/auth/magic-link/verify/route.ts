import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { getCollection } from '@/lib/astradb';
import { createSessionToken } from '@/lib/sessionToken';
import { nextPathOrHome } from '@/lib/signInReturn';
import {
  buildUserSession,
  getRequestOrigin,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
} from '@/lib/auth';

/**
 * GET /api/auth/magic-link/verify?token=...
 *
 * The link from the sign-in email lands here. A valid, unexpired token signs the visitor in
 * (sets the session cookie) and drops them into the app; anything else bounces to the sign-in
 * screen with `?magic=invalid`. Tokens are single-use and stored hashed.
 */
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function GET(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const invalid = NextResponse.redirect(`${origin}/?signin=1&magic=invalid`);

  try {
    const token = request.nextUrl.searchParams.get('token') || '';
    if (!token || token.length < 32) return invalid;

    const collection = await getCollection('usersandloobricates');
    const user = await collection.findOne({
      magicTokenHash: hashToken(token),
      dataType: 'userAccount',
    });
    if (!user) return invalid;

    const expiresAt = new Date(user.magicTokenExpiresAt || 0).getTime();
    if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
      await collection.updateOne({ _id: user._id }, { $unset: { magicTokenHash: '', magicTokenExpiresAt: '' } });
      return invalid;
    }

    // The place (or screen) the person was on when they asked for the link.
    // Only a checked in-app path is honoured; anything else falls back to the map.
    const nextPath = nextPathOrHome(user.magicNextPath);

    // Single use: burn the token before issuing the session. Also drop any legacy
    // password hash from older accounts now that magic links are the only way in.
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
    const response = NextResponse.redirect(`${origin}${nextPath}`);
    response.cookies.set(SESSION_COOKIE_NAME, createSessionToken(session), SESSION_COOKIE_OPTIONS);
    return response;
  } catch (error) {
    console.error('Error in /api/auth/magic-link/verify:', error);
    return invalid;
  }
}
