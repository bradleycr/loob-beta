import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from './db/index';
import { createSessionToken, readSessionToken, SESSION_COOKIE_NAME } from './sessionToken';
import { AvatarConfig, normalizeAvatar } from './avatar';
import { type CompanionLookMap, normalizeCompanionLooks } from './companionLook';
import { FEATURES } from './featureFlags';

const astraDb = getDb();

export { SESSION_COOKIE_NAME };
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: SESSION_MAX_AGE,
  path: '/'
};

export interface UserSession {
  userId: string;
  pseudonym: string;
  email: string | null;
  phone: string | null;
  isAnonymous: boolean;
  hasChosenCompanion: boolean;
  activeCompanion: any | null;
  discoveredCompanions: any[];
  connectedLoobricates: any[];
  /** Street-level explorer look (option ids, see lib/avatar). Absent on legacy sessions. */
  avatar?: AvatarConfig;
  companionLooks?: CompanionLookMap;
  /** ISO timestamp of account creation (null for anonymous/legacy accounts). */
  createdAt?: string | null;
  /** True for Loob admin accounts. Only used to hide admin-only controls in the UI. */
  isAdmin?: boolean;
}

/**
 * Build the public session payload from a `userAccount` document. Never includes auth hashes or tokens.
 */
export function buildUserSession(userDoc: any): UserSession {
  return {
    userId: userDoc._id,
    pseudonym: userDoc.displayPseudonym || userDoc.pseudonym || 'Explorer',
    email: userDoc.email || null,
    phone: userDoc.phone || null,
    isAnonymous: false,
    hasChosenCompanion: userDoc.hasChosenCompanion || false,
    activeCompanion: userDoc.activeCompanion || null,
    discoveredCompanions: userDoc.discoveredCompanions || [],
    connectedLoobricates: userDoc.connectedLoobricates || [],
    avatar: normalizeAvatar(userDoc.avatar),
    companionLooks: normalizeCompanionLooks(userDoc.companionLooks),
    createdAt: userDoc.createdAt || null,
    isAdmin: userDoc.isAdmin === true
  };
}

/** Public origin of the incoming request (works behind Vercel's proxy in production). */
export function getRequestOrigin(request: NextRequest): string {
  const headers = request.headers;
  const proto = headers.get('x-forwarded-proto') || (process.env.NODE_ENV === 'production' ? 'https' : 'http');
  const host = headers.get('x-forwarded-host') || headers.get('host');
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
}

export async function getLibraryCollection() {
  try {
    return await astraDb.collection('usersandloobricates');
  } catch (error) {
    console.error('Error accessing library collection:', error);
    throw new Error('Database connection failed.');
  }
}

export async function setSessionCookie(sessionData: UserSession) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, createSessionToken(sessionData), SESSION_COOKIE_OPTIONS);
}

export async function getSessionCookie(): Promise<UserSession | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  
  if (!sessionCookie?.value) {
    return null;
  }

  const parsed = readSessionToken<UserSession>(sessionCookie.value);
  if (!parsed) {
    return null;
  }
  if (parsed.session.isAnonymous && !FEATURES.guestAccess) {
    return null;
  }
  return parsed.session;
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function verifySession(request: NextRequest): Promise<UserSession | null> {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME);
  
  if (!sessionCookie?.value) {
    return null;
  }

  try {
    const parsed = readSessionToken<UserSession>(sessionCookie.value);
    if (!parsed) {
      return null;
    }
    const sessionData = parsed.session;

    if (sessionData.isAnonymous) {
      // Guest sessions are disabled by default; an old anonymous cookie must not
      // keep granting access once the production app is account-only.
      return FEATURES.guestAccess ? sessionData : null;
    }
    
    // Verify user exists in database
    const libraryCollection = await getLibraryCollection();
    const userDoc = await libraryCollection.findOne({
      _id: sessionData.userId,
      dataType: 'userAccount'
    });

    if (!userDoc) {
      return null;
    }

    return sessionData;
  } catch (error) {
    console.error('Error verifying session:', error);
    return null;
  }
}

export function requireAuth(request: NextRequest) {
  const session = request.cookies.get(SESSION_COOKIE_NAME);
  
  if (!session?.value) {
    return NextResponse.json(
      { error: 'Authentication required' },
      { status: 401 }
    );
  }
  
  return null; // Continue if authenticated
} 