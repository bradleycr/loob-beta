import { NextRequest, NextResponse } from 'next/server';
import { setSessionCookie, UserSession } from '@/lib/auth';
import { FEATURES } from '@/lib/featureFlags';

// Utility function for handling errors
const handleError = (message: string, status: number, code: string = '') => {
  console.error(`[ERROR]: ${message}`);
  return NextResponse.json({ error: message, code }, { status });
};

/**
 * POST /api/auth/login
 *
 * Loob user accounts are passwordless: this endpoint now only creates anonymous
 * guest sessions. Any attempt at an account login is refused and pointed at
 * /api/auth/magic-link, which both signs in and creates accounts by email link.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const isAnonymous = body?.isAnonymous === true;

    if (!isAnonymous) {
      return handleError(
        'Loob accounts sign in with an email link. Tap “Email me a sign-in link”.',
        410,
        'magic_link_required'
      );
    }

    if (!FEATURES.guestAccess) {
      return handleError(
        'Guest browsing is off. Sign in with an email link to continue.',
        403,
        'guest_disabled'
      );
    }

    const anonymousPseudonym = body?.pseudonym;
    const anonymousUser: UserSession = {
      userId: `anon-${crypto.randomUUID()}`,
      pseudonym: anonymousPseudonym?.trim() || 'Anonymous Explorer',
      email: null,
      phone: null,
      isAnonymous: true,
      connectedLoobricates: [],
      discoveredCompanions: [],
      hasChosenCompanion: false,
      activeCompanion: null,
    };

    await setSessionCookie(anonymousUser);

    return NextResponse.json({
      message: 'Anonymous session started.',
      user: anonymousUser,
    });
  } catch (error) {
    console.error('Error in /api/auth/login:', error);
    return handleError('Internal Server Error', 500, 'internal_error');
  }
}
