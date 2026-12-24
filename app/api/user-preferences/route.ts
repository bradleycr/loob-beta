import { NextRequest, NextResponse } from 'next/server';
import { getSessionCookie } from '@/lib/auth';
import { getDb } from '../../../lib/db/index';

const astraDb = getDb();

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const { userId: requestedUserId, preferences } = await request.json();
    const providedUserId = typeof requestedUserId === 'string' ? requestedUserId.trim() : '';
    const userId = providedUserId || session.userId;
    
    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }

    if (userId !== session.userId) {
      return NextResponse.json(
        { error: 'You can only update your own preferences' },
        { status: 403 }
      );
    }

    if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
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

    const updateData: Record<string, any> = { 
      updatedAt: new Date().toISOString() 
    };

    // Companion selection lives on the account; every other preference is
    // stored inside the preferences object rather than spread onto the account
    // (spreading allowed arbitrary keys to overwrite account fields).
    if (preferences.activeCompanion) {
      if (typeof preferences.activeCompanion === 'string') {
        updateData.activeCompanion = { id: preferences.activeCompanion };
        updateData.hasChosenCompanion = true;
      } else if (typeof preferences.activeCompanion === 'object' && preferences.activeCompanion.id) {
        updateData.activeCompanion = preferences.activeCompanion;
        updateData.hasChosenCompanion = true;
      }
    }

    const { activeCompanion: _activeCompanion, ...storedPreferences } = preferences;
    const existingPreferences =
      user.preferences && typeof user.preferences === 'object' && !Array.isArray(user.preferences)
        ? user.preferences
        : {};
    updateData.preferences = { ...existingPreferences, ...storedPreferences };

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

    if (!updatedUser) {
      return NextResponse.json(
        { error: 'User not found after update' },
        { status: 404 }
      );
    }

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