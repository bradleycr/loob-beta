import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../../lib/db/index';
import { changeMembership, MembershipError } from '../../../../../lib/loobrary/connections';

const astraDb = getDb();

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params;

  try {
    const { loobricateId, action } = await request.json();

    if (!loobricateId || !action) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const libraryCollection = await astraDb.collection('usersandloobricates');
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
