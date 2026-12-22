import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../../lib/db/index';
import { changeMembership, MembershipError } from '../../../../../lib/loobrary/connections';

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
    const { userId, username, action } = await request.json();

    if ((!userId && !username) || !action) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const libraryCollection = await getLibraryCollection();
    const result = await changeMembership(
      libraryCollection,
      loobricateId,
      { userId, username },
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
