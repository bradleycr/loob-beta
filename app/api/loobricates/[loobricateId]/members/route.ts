import { NextRequest, NextResponse } from 'next/server';
import { getSessionCookie } from '@/lib/auth';
import { getDb } from '../../../../../lib/db/index';
import { changeMembership, MembershipError } from '../../../../../lib/loobrary/connections';
import {
  isInviteOnly,
  isLoobricateAdmin,
  isLoobricateMember,
} from '../../../../../lib/loobrary/publicView';

const astraDb = getDb();

async function getLibraryCollection() {
  try {
    return await astraDb.collection('usersandloobricates');
  } catch (error) {
    console.error('Error accessing library collection:', error);
    throw new Error('Database connection failed.');
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ loobricateId: string }> }
) {
  const { loobricateId } = await params;

  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const { userId, action } = await request.json();

    if (!userId || !action) {
      return NextResponse.json(
        { error: 'Missing required fields: userId and action' },
        { status: 400 }
      );
    }

    // Identity comes from the verified session only. A display name is never
    // accepted as proof of who is asking.
    const libraryCollection = await getLibraryCollection();
    const row = await libraryCollection.findOne({
      _id: loobricateId,
      dataType: 'loobricate',
    });
    const viewer = { userId: session.userId };
    const isAdmin = isLoobricateAdmin(row, viewer);
    const isSelf = String(userId) === String(session.userId);

    if (!isSelf && !isAdmin) {
      return NextResponse.json(
        { error: 'You can only change your own membership' },
        { status: 403 }
      );
    }
    if (action === 'add' && !isAdmin && isInviteOnly(row) && !isLoobricateMember(row, viewer)) {
      return NextResponse.json(
        { error: 'This Loobricate is invite only. Ask an admin to add you.', code: 'invite_only' },
        { status: 403 }
      );
    }

    const result = await changeMembership(
      libraryCollection,
      loobricateId,
      { userId: String(userId) },
      action
    );

    return NextResponse.json({
      message: `Successfully ${action}ed user to loobricate`,
      members: result.members,
      admins: result.admins,
      connectedLoobricates: result.connectedLoobricates,
    });
  } catch (error) {
    if (error instanceof MembershipError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error updating loobricate members:', error);
    return NextResponse.json(
      { error: 'Failed to update loobricate members' },
      { status: 500 }
    );
  }
}
