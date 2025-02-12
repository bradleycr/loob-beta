import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '@/lib/astraDB';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: { userId: string } }
) {
  try {
    // Properly await and destructure the userId
    const params = await Promise.resolve(context.params);
    const { userId } = params;
    
    console.log('Fetching user data for:', userId);
    
    // Ensure userId is available before using it
    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }

    const libraryCollection = await astraDb.collection('usersandloobricates');
    
    // Find user data using _id
    const userData = await libraryCollection.findOne({
      _id: userId,
      dataType: 'userAccount'
    });

    if (!userData) {
      console.log('User not found:', userId);
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Initialize discoveredCompanions if it doesn't exist
    if (!userData.discoveredCompanions) {
      await libraryCollection.updateOne(
        { _id: userId, dataType: 'userAccount' },
        { 
          $set: { 
            discoveredCompanions: [],
            updatedAt: new Date().toISOString()
          } 
        }
      );
      userData.discoveredCompanions = [];
    }

    // Find connected loobricates where user is either a member or admin
    const loobricates = await libraryCollection.find({
      dataType: 'loobricate',
      $or: [
        { members: userId },
        { admins: userId }
      ]
    }).toArray();

    console.log('Found loobricates:', loobricates);

    // Return both user data and loobricates
    return NextResponse.json({
      user: userData,
      connectedLoobricates: loobricates || []
    });

  } catch (error) {
    console.error('Error fetching user data:', error);
    return NextResponse.json(
      { error: 'Failed to fetch user data' },
      { status: 500 }
    );
  }
} 