import { NextRequest, NextResponse } from 'next/server';
import { getCollection } from '@/lib/astradb';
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
      
      // Find user data by id, falling back to pseudonym for legacy links.
      let userData = await libraryCollection.findOne({
        _id: userId,
        dataType: 'userAccount'
      });
      if (!userData) {
        userData = await libraryCollection.findOne({
          pseudonym: decodeURIComponent(userId),
          dataType: 'userAccount'
        });
      }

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