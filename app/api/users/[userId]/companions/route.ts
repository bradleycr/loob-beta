import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '@/lib/astraDB';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { params: { userId: string } }
) {
  try {
    const params = await Promise.resolve(context.params);
    const { userId } = params;
    
    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { activeCompanion, discoveredCompanions, hasChosenCompanion } = body;

    // Enhanced validation
    if (!activeCompanion || typeof activeCompanion !== 'object' || !activeCompanion.id) {
      return NextResponse.json(
        { error: 'Invalid activeCompanion format - must be an object with at least an id property' },
        { status: 400 }
      );
    }

    if (!discoveredCompanions || !Array.isArray(discoveredCompanions)) {
      return NextResponse.json(
        { error: 'Invalid discoveredCompanions format - must be an array' },
        { status: 400 }
      );
    }

    const libraryCollection = await astraDb.collection('usersandloobricates');
    
    // First check if user exists
    const user = await libraryCollection.findOne({ 
      _id: userId, 
      dataType: 'userAccount' 
    });

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Log the data being saved for debugging
    console.log('Saving companion data:', {
      activeCompanion,
      discoveredCompanions,
      hasChosenCompanion
    });

    // Update user document with companion data
    const result = await libraryCollection.updateOne(
      { _id: userId, dataType: 'userAccount' },
      { 
        $set: { 
          activeCompanion,
          discoveredCompanions: discoveredCompanions || [],
          hasChosenCompanion: hasChosenCompanion === true,
          updatedAt: new Date().toISOString()
        } 
      }
    );

    if (!result) {
      return NextResponse.json(
        { error: 'Failed to update user companion data' },
        { status: 500 }
      );
    }

    // Fetch the updated user data to confirm changes
    const updatedUser = await libraryCollection.findOne({
      _id: userId,
      dataType: 'userAccount'
    });

    // Log the saved data for verification
    console.log('Saved companion data:', {
      activeCompanion: updatedUser.activeCompanion,
      discoveredCompanions: updatedUser.discoveredCompanions,
      hasChosenCompanion: updatedUser.hasChosenCompanion
    });

    return NextResponse.json({
      message: 'Companion data updated successfully',
      user: {
        activeCompanion: updatedUser.activeCompanion,
        discoveredCompanions: updatedUser.discoveredCompanions,
        hasChosenCompanion: updatedUser.hasChosenCompanion
      }
    });

  } catch (error) {
    console.error('Error updating companion data:', error);
    return NextResponse.json(
      { error: 'Failed to update companion data' },
      { status: 500 }
    );
  }
} 