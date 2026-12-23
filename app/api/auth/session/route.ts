import { NextRequest, NextResponse } from 'next/server';
import {
  buildUserSession,
  clearSessionCookie,
  getLibraryCollection,
  getSessionCookie,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifySession
} from '@/lib/auth';
import { readSessionToken, sessionSigningStatus } from '@/lib/sessionToken';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const session = await verifySession(request);
    // Signing state rides along so config drift (e.g. a missing SESSION_SECRET
    // in a deployment) is visible in the session probe, not just server logs.
    const signing = sessionSigningStatus();

    if (!session) {
      // Drop a stale guest cookie when guest access is off, so an old anonymous
      // session can't linger in the browser after accounts-only ships.
      const raw = request.cookies.get(SESSION_COOKIE_NAME)?.value;
      if (raw) {
        const parsed = readSessionToken(raw);
        if (parsed?.session?.isAnonymous) {
          await clearSessionCookie();
        }
      }
      return NextResponse.json(
        { user: null, signing },
        { status: 200 }
      );
    }

    // Anonymous sessions are stateless snapshots; return them as-is.
    // If the cookie predates signing, re-issue it signed so legacy tokens retire.
    if (session.isAnonymous) {
      const raw = request.cookies.get(SESSION_COOKIE_NAME)?.value;
      if (readSessionToken(raw)?.legacy) {
        await setSessionCookie(session);
      }
      return NextResponse.json({ user: session, signing });
    }

    // Signed-in sessions: read the current account so the client sees fresh companion
    // choices and profile state instead of whatever was true when the cookie was issued.
    // Without this, reloading after bonding a starter sent the old cookie (no companion),
    // briefly re-showing the picker and feeding the companion sync loop.
    try {
      const libraryCollection = await getLibraryCollection();
      const userDoc = await libraryCollection.findOne({
        _id: session.userId,
        dataType: 'userAccount'
      });

      if (!userDoc) {
        return NextResponse.json({ user: null, signing }, { status: 200 });
      }

      const freshSession = buildUserSession(userDoc);

      // Keep the cookie aligned with the account so other routes that read it stay fresh.
      const cookieSession = await getSessionCookie();
      if (cookieSession?.userId === freshSession.userId) {
        await setSessionCookie(freshSession);
      }

      return NextResponse.json({ user: freshSession, signing });
    } catch (dbError) {
      console.error('Error loading fresh session user:', dbError);
      // Fall back to the cookie snapshot so a transient DB read doesn't sign the user out.
      return NextResponse.json({ user: session, signing });
    }
  } catch (error) {
    console.error('Error in /api/auth/session:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
