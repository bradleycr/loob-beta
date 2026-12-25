import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../../lib/db/index';
import { getSessionCookie } from '../../../../../lib/auth';
import { changeMembership, MembershipError } from '../../../../../lib/loobrary/connections';
import { isLoobricateAdmin } from '../../../../../lib/loobrary/publicView';

const astraDb = getDb();

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params;

  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const { loobricateId, action } = await request.json();

    if (!loobricateId || !action) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const libraryCollection = await astraDb.collection('usersandloobricates');

    // Only the person themselves (by verified account id) or an admin of the
    // Loobricate (by verified account id) may change a membership.
    const isSelf = String(userId) === String(session.userId);
    if (!isSelf) {
      const row = await libraryCollection.findOne({
        _id: loobricateId,
        dataType: 'loobricate',
      });
      if (!isLoobricateAdmin(row, { userId: session.userId })) {
        return NextResponse.json(
          { error: 'Only an admin of this Loobricate can change another member' },
          { status: 403 }
        );
      }
    }

    const result = await changeMembership(
      libraryCollection,
      loobricateId,
      { userId },
      action
    );

    return NextResponse.json({
      message: `Successfully ${action}ed loobricate connection`,
      members: result.members,
      admins: result.admins,
      connectedLoobricates: result.connectedLoobricates,
    });
  } catch (error) {
    if (error instanceof MembershipError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error updating user loobricates:', error);
    return NextResponse.json(
      { error: 'Failed to update user loobricates' },
      { status: 500 }
    );
  }
}
