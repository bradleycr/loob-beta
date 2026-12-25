import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../../../lib/db/index';
import { getSessionCookie } from '../../../../../../lib/auth';
import { changeMembership, MembershipError } from '../../../../../../lib/loobrary/connections';
import { isLoobricateAdmin } from '../../../../../../lib/loobrary/publicView';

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
 * Add or remove a loobricate for the account id in the path. The route keeps
 * its legacy `by-username` path name, but the value must be the account id:
 * display names are never resolved to accounts.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const { username } = await params;
    const { loobricateId, action } = await request.json();

    if (!loobricateId || !action) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const collection = await getCollection();

    // The username only resolves *which* account to change; permission comes
    // from the verified session account id being an admin of the Loobricate.
    const row = await collection.findOne({ _id: loobricateId, dataType: 'loobricate' });
    if (!isLoobricateAdmin(row, { userId: session.userId })) {
      return NextResponse.json(
        { error: 'Only an admin of this Loobricate can change its members' },
        { status: 403 }
      );
    }

    // Ids only: the panel passes the account id it was given in the member
    // list. A display name is not an identity and is not resolved here.
    const result = await changeMembership(
      collection,
      loobricateId,
      { userId: decodeURIComponent(username) },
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
