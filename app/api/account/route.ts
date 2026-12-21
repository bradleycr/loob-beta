import { NextRequest, NextResponse } from 'next/server';
import {
  buildUserSession,
  getLibraryCollection,
  getSessionCookie,
  setSessionCookie,
} from '@/lib/auth';

const MAX_DISPLAY_NAME = 32;

/**
 * Update the signed-in account's display name. Only `displayPseudonym` changes —
 * `pseudonym` is the lowercase key entries are stored under and must stay put.
 * The session cookie is refreshed so the new name shows up immediately.
 */
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    const displayName = (body?.displayName ?? '').toString().trim();

    if (!displayName) {
      return NextResponse.json(
        { error: 'Display name is required.', code: 'missing_fields', missingFields: ['displayName'] },
        { status: 400 }
      );
    }
    if (displayName.length > MAX_DISPLAY_NAME) {
      return NextResponse.json(
        { error: `Display name must be ${MAX_DISPLAY_NAME} characters or fewer.`, code: 'invalid_pseudonym' },
        { status: 400 }
      );
    }

    const collection = await getLibraryCollection();
    const userDoc = await collection.findOne({ _id: session.userId, dataType: 'userAccount' });
    if (!userDoc) {
      return NextResponse.json(
        { error: 'Account not found.', code: 'account_not_found' },
        { status: 404 }
      );
    }

    // Mirror signup's uniqueness rule: the lowercase form is what pseudonym lookups use.
    const clash = await collection.findOne({
      pseudonym: displayName.toLowerCase(),
      dataType: 'userAccount',
    });
    if (clash && String(clash._id) !== String(userDoc._id)) {
      return NextResponse.json(
        { error: 'This display name is already taken.', code: 'duplicate_pseudonym' },
        { status: 400 }
      );
    }

    const updatedAt = new Date().toISOString();
    await collection.updateOne(
      { _id: session.userId, dataType: 'userAccount' },
      { $set: { displayPseudonym: displayName, updatedAt } }
    );

    const nextSession = buildUserSession({
      ...userDoc,
      displayPseudonym: displayName,
      updatedAt,
    });
    await setSessionCookie(nextSession);

    return NextResponse.json({ message: 'Display name updated.', user: nextSession });
  } catch (error) {
    console.error('Error in PATCH /api/account:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
