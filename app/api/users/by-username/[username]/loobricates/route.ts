import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../../../lib/db/index';
import { changeMembership, MembershipError } from '../../../../../../lib/loobrary/connections';

const astraDb = getDb();

async function getCollection() {
  try {
    return await astraDb.collection('usersandloobricates');
  } catch (error) {
    console.error('Error accessing usersandloobricates collection:', error);
    throw new Error('Database connection failed.');
  }
}

/**
 * Add or remove a loobricate from a user addressed by username. Used by the
 * admin panel when removing a member/admin whose numeric id it does not hold.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const { username } = await params;
    const { loobricateId, action } = await request.json();

    if (!loobricateId || !action) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const collection = await getCollection();
    const result = await changeMembership(
      collection,
      loobricateId,
      { username: decodeURIComponent(username) },
      action
    );

    return NextResponse.json({
      message: `Successfully updated loobricates for ${username}`,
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
