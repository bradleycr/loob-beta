import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../lib/db/index';
import { getSessionCookie } from '../../../../lib/auth';

const astraDb = getDb();

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const { username, userId: bodyUserId } = await request.json();
    const collection = await astraDb.collection('usersandloobricates');

    // Account ids only. This used to look people up by display name and write
    // to their document; a display name is user-chosen, so it is not an
    // identity. Callers now pass the account id.
    const wanted = String(bodyUserId || username || '').trim();
    const user = wanted
      ? await collection.findOne({ _id: wanted as any, dataType: 'userAccount' })
      : null;

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // If found, update their connectedLoobricates array if it doesn't exist
    if (!user.connectedLoobricates) {
      await collection.updateOne(
        { _id: user._id },
        { 
          $set: { 
            connectedLoobricates: [],
            updatedAt: new Date().toISOString()
          } 
        }
      );
    }

    return NextResponse.json({ 
      success: true, 
      userId: user._id,
      pseudonym: user.pseudonym 
    });
  } catch (error) {
    console.error('Error verifying user:', error);
    return NextResponse.json(
      { error: 'Failed to verify user' },
      { status: 500 }
    );
  }
} 