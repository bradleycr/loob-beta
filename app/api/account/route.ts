import { NextRequest, NextResponse } from 'next/server';
import {
  buildUserSession,
  getLibraryCollection,
  getSessionCookie,
  setSessionCookie,
} from '@/lib/auth';
import { normalizeAvatar } from '@/lib/avatar';
import { normalizeCompanionLooks } from '@/lib/companionLook';

const MAX_DISPLAY_NAME = 32;

/**
 * Update the signed-in account's display name and/or avatar. Only `displayPseudonym`
 * changes for the name — `pseudonym` is the lowercase key entries are stored under and
 * must stay put. The session cookie is refreshed so changes show up immediately.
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
    const rawDisplayName = body?.displayName;
    const rawAvatar = body?.avatar;
    const rawCompanionLooks = body?.companionLooks;
    const hasDisplayName = rawDisplayName !== undefined && rawDisplayName !== null;
    const hasAvatar = rawAvatar !== undefined && rawAvatar !== null;
    const hasCompanionLooks = rawCompanionLooks !== undefined && rawCompanionLooks !== null;
    const displayName = hasDisplayName ? rawDisplayName.toString().trim() : '';

    if (!hasDisplayName && !hasAvatar && !hasCompanionLooks) {
      return NextResponse.json(
        {
          error: 'Display name, avatar or companion look is required.',
          code: 'missing_fields',
          missingFields: ['displayName'],
        },
        { status: 400 }
      );
    }
    if (hasDisplayName && !displayName) {
      return NextResponse.json(
        { error: 'Display name is required.', code: 'missing_fields', missingFields: ['displayName'] },
        { status: 400 }
      );
    }
    if (hasDisplayName && displayName.length > MAX_DISPLAY_NAME) {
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

    const updates: Record<string, unknown> = {};
    if (hasDisplayName) {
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
      updates.displayPseudonym = displayName;
    }

    let savedAvatar = userDoc.avatar;
    if (hasAvatar) {
      // normalizeAvatar guarantees only known option ids and safe fallbacks are stored.
      savedAvatar = normalizeAvatar(rawAvatar);
      updates.avatar = savedAvatar;
    }

    let savedCompanionLooks = userDoc.companionLooks;
    if (hasCompanionLooks) {
      savedCompanionLooks = normalizeCompanionLooks(rawCompanionLooks);
      updates.companionLooks = savedCompanionLooks;
    }

    const updatedAt = new Date().toISOString();
    updates.updatedAt = updatedAt;
    await collection.updateOne(
      { _id: session.userId, dataType: 'userAccount' },
      { $set: updates }
    );

    const nextSession = buildUserSession({
      ...userDoc,
      ...(hasDisplayName ? { displayPseudonym: displayName } : {}),
      avatar: savedAvatar,
      companionLooks: savedCompanionLooks,
      updatedAt,
    });
    await setSessionCookie(nextSession);

    return NextResponse.json({
      message: hasDisplayName
        ? 'Display name updated.'
        : hasAvatar
          ? 'Avatar updated.'
          : 'Companion look updated.',
      user: nextSession,
    });
  } catch (error) {
    console.error('Error in PATCH /api/account:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
