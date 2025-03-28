import { NextRequest, NextResponse } from 'next/server';
import { AstraDB } from '@datastax/astra-db-ts';

const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

export async function POST(request: NextRequest) {
  try {
    const { userId, preferences } = await request.json();
    
    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }

    if (!preferences || typeof preferences !== 'object') {
      return NextResponse.json(
        { error: 'Preferences must be a valid object' },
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

    // Update user document with new preferences
    const updateData: Record<string, any> = { 
      updatedAt: new Date().toISOString() 
    };

    // Handle preferences.activeCompanion specially if it's a string
    if (preferences.activeCompanion) {
      if (typeof preferences.activeCompanion === 'string') {
        // Create a proper activeCompanion object with id
        updateData.activeCompanion = { id: preferences.activeCompanion };
        updateData.hasChosenCompanion = true;
      } else if (typeof preferences.activeCompanion === 'object' && preferences.activeCompanion.id) {
        // Use as is if it's a proper object with id
        updateData.activeCompanion = preferences.activeCompanion;
        updateData.hasChosenCompanion = true;
      }
    }

    // Handle other preferences
    Object.entries(preferences).forEach(([key, value]) => {
      if (key !== 'activeCompanion') {
        updateData[key] = value;
      }
    });

    // Update user document
    const result = await libraryCollection.updateOne(
      { _id: userId, dataType: 'userAccount' },
      { $set: updateData }
    );

    if (!result) {
      return NextResponse.json(
        { error: 'Failed to update user preferences' },
        { status: 500 }
      );
    }

    // Fetch the updated user data to confirm changes
    const updatedUser = await libraryCollection.findOne({
      _id: userId,
      dataType: 'userAccount'
    });

    return NextResponse.json({
      message: 'User preferences updated successfully',
      user: {
        activeCompanion: updatedUser.activeCompanion,
        hasChosenCompanion: updatedUser.hasChosenCompanion,
        preferences: updatedUser.preferences
      }
    });

  } catch (error) {
    console.error('Error updating user preferences:', error);
    return NextResponse.json(
      { error: 'Failed to update user preferences' },
      { status: 500 }
    );
  }
} 