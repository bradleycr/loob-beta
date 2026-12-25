import { NextRequest, NextResponse } from 'next/server';
import { getCollection } from '@/lib/astradb';
import { getSessionCookie } from '@/lib/auth';
import { resolveUserConnections } from '@/lib/loobrary/connections';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: { userId: string } }
) {
  try {
    // Properly await the params before accessing userId
    const params = await Promise.resolve(context.params);
    const { userId } = params;
    
    // Basic validation of userId
    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }

    try {
      // Get the collection directly - this will create a connection if needed
      const libraryCollection = await getCollection('usersandloobricates');
      
      // This record carries email and phone, so only the signed-in account may
      // read it, and only its own: the account id in the path must be the one
      // from the verified session (a display name is never accepted here).
      const session = await getSessionCookie();
      if (!session || session.isAnonymous || !session.userId) {
        return NextResponse.json(
          { error: 'Authentication required', code: 'not_authenticated' },
          { status: 401 }
        );
      }
      if (String(session.userId) !== String(decodeURIComponent(userId))) {
        return NextResponse.json(
          { error: 'You can only read your own account' },
          { status: 403 }
        );
      }

      // Find user data by verified account id.
      let userData = await libraryCollection.findOne({
        _id: session.userId,
        dataType: 'userAccount'
      });

      if (!userData) {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        );
      }

      // Initialize discoveredCompanions if it doesn't exist
      if (!userData.discoveredCompanions) {
        await libraryCollection.updateOne(
          { _id: userData._id, dataType: 'userAccount' },
          { 
            $set: { 
              discoveredCompanions: [],
              updatedAt: new Date().toISOString()
            } 
          }
        );
        userData.discoveredCompanions = [];
      }

      // Connected loobricates: union of membership records and stored mirror.
      const loobricates = await resolveUserConnections(libraryCollection, userData);

      // Return both user data and loobricates
      return NextResponse.json({
        user: userData,
        connectedLoobricates: loobricates || []
      });
    } catch (dbError) {
      console.error('Database error:', dbError);
      return NextResponse.json(
        { 
          error: 'Database error', 
          details: dbError instanceof Error ? dbError.message : 'Unknown database error' 
        },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('Error fetching user data:', error);
    return NextResponse.json(
      { 
        error: 'Failed to fetch user data',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
} 