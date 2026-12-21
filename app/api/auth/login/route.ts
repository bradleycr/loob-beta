import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import {
  buildUserSession,
  getLibraryCollection,
  setSessionCookie,
  UserSession
} from '@/lib/auth';

// Utility function for handling errors
const handleError = (message: string, status: number, code: string = '') => {
  console.error(`[ERROR]: ${message}`);
  return NextResponse.json({ error: message, code }, { status });
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { isAnonymous, password } = body || {};
    // `identifier` is the modern field (email or pseudonym). Keep `pseudonym`/`email` for older clients.
    const identifier = (body?.identifier ?? body?.email ?? body?.pseudonym ?? '').toString().trim();
    const anonymousPseudonym = body?.pseudonym;

    if (isAnonymous) {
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
    }

    if (!identifier || !password) {
      return handleError('Missing email/pseudonym or password.', 400, 'missing_fields');
    }

    const libraryCollection = await getLibraryCollection();

    // Email addresses are stored lowercased; pseudonyms too. Look up by whichever the visitor typed.
    const isEmail = identifier.includes('@');
    const userDoc = await libraryCollection.findOne(
      isEmail
        ? { email: identifier.toLowerCase(), dataType: 'userAccount' }
        // Sign-up stores pseudonyms lowercased, so match the same way (case-insensitive login).
        : { pseudonym: identifier.toLowerCase(), dataType: 'userAccount' }
    );

    if (!userDoc) {
      return handleError('Invalid login or password.', 401, 'invalid_credentials');
    }

    // Accounts created through a magic link have no password yet.
    if (!userDoc.password) {
      return handleError(
        'This account signs in with an email link. Use “Email me a sign-in link”.',
        401,
        'magic_link_required'
      );
    }

    const passwordMatch = await bcrypt.compare(password, userDoc.password);

    if (!passwordMatch) {
      return handleError('Invalid login or password.', 401, 'invalid_credentials');
    }

    // Ensure the user document has an _id
    if (!userDoc._id) {
      return handleError('User document is missing ID.', 500, 'invalid_user');
    }

    const safeUserData: UserSession = buildUserSession(userDoc);

    // Log the user data for debugging (only in development)
    if (process.env.NODE_ENV === 'development') {
      console.log('Login successful for user:', {
        userId: safeUserData.userId,
        pseudonym: safeUserData.pseudonym
      });
    }

    // Backfill any missing fields on older accounts
    if (!userDoc.connectedLoobricates || !userDoc.discoveredCompanions) {
      await libraryCollection.updateOne(
        { _id: userDoc._id },
        {
          $set: {
            connectedLoobricates: safeUserData.connectedLoobricates,
            discoveredCompanions: safeUserData.discoveredCompanions,
            hasChosenCompanion: safeUserData.hasChosenCompanion,
            activeCompanion: safeUserData.activeCompanion,
            updatedAt: new Date().toISOString()
          }
        }
      );
    }

    // Set session cookie
    await setSessionCookie(safeUserData);

    return NextResponse.json({
      message: 'Login successful.',
      user: safeUserData
    });

  } catch (error) {
    console.error('Error in /api/auth/login:', error);
    return handleError('Internal Server Error', 500, 'internal_error');
  }
}
