import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '@/lib/astradb';

/**
 * Returns whether the given Loob user has an Omi account linked.
 * The client asks fresh on open so a link made in the Omi app shows up
 * without reloading the whole session.
 */
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    if (!userId) {
      return NextResponse.json({ error: 'Missing required parameter: userId' }, { status: 400 });
    }

    const usersCollection = await astraDb.collection('usersandloobricates');
    const user = await usersCollection.findOne({ _id: userId, dataType: 'userAccount' });

    if (!user) {
      return NextResponse.json({ connected: false });
    }

    return NextResponse.json({
      connected: Boolean(user.omiUid),
      omiUid: user.omiUid || null,
    });
  } catch (error: any) {
    console.error('Omi status check failed:', error);
    return NextResponse.json({ error: 'Failed to check Omi connection' }, { status: 500 });
  }
}
