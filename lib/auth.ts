import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { AstraDB } from '@datastax/astra-db-ts';

const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

export const SESSION_COOKIE_NAME = 'loob_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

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
}

export async function getLibraryCollection() {
  try {
    return await astraDb.collection('usersandloobricates');
  } catch (error) {
    console.error('Error accessing library collection:', error);
    throw new Error('Database connection failed.');
  }
}

export function setSessionCookie(sessionData: UserSession) {
  const cookieStore = cookies();
  cookieStore.set(SESSION_COOKIE_NAME, JSON.stringify(sessionData), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: SESSION_MAX_AGE,
    path: '/'
  });
}

export function getSessionCookie(): UserSession | null {
  const cookieStore = cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  
  if (!sessionCookie?.value) {
    return null;
  }

  try {
    return JSON.parse(sessionCookie.value);
  } catch (error) {
    console.error('Error parsing session cookie:', error);
    return null;
  }
}

export function clearSessionCookie() {
  const cookieStore = cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function verifySession(request: NextRequest): Promise<UserSession | null> {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME);
  
  if (!sessionCookie?.value) {
    return null;
  }

  try {
    const sessionData = JSON.parse(sessionCookie.value) as UserSession;
    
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