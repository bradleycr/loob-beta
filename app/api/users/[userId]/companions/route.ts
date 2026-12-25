import { NextRequest, NextResponse } from 'next/server';
import { getSessionCookie } from '@/lib/auth';
import { getCollection } from '@/lib/astradb';
import { companionIdOf, decideCompanionUpdate } from '@/lib/companions/access';

// Create a simple in-memory cache for companion update operations
// to prevent duplicate API calls in quick succession
const recentUpdates = new Map<string, { timestamp: number, data: any }>();
const DEBOUNCE_TIME = 2000; // 2 seconds debounce

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { params: { userId: string } }
) {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const params = await Promise.resolve(context.params);
    const { userId } = params;
    
    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }

    if (session.userId !== userId) {
      return NextResponse.json(
        { error: 'You can only update your own companion' },
        { status: 403 }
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

    // Create a cache key from userId and activeCompanion.id
    const requestedActiveId = companionIdOf(activeCompanion) || '';
    const cacheKey = `${userId}-${requestedActiveId}`;
    
    // Check if we've recently processed this same update
    const recentUpdate = recentUpdates.get(cacheKey);
    if (recentUpdate) {
      const timeSinceLastUpdate = Date.now() - recentUpdate.timestamp;
      
      // If this is a duplicate request within the debounce window, return the cached response
      if (timeSinceLastUpdate < DEBOUNCE_TIME && 
          JSON.stringify(recentUpdate.data) === JSON.stringify(body)) {
        console.log(`Debounced duplicate companion update for user ${userId} - activeCompanion: ${activeCompanion.id}`);
        return NextResponse.json({
          message: 'Companion data already updated (debounced)',
          user: recentUpdate.data
        });
      }
    }

    // Use the getCollection helper function for better error handling
    const libraryCollection = await getCollection('usersandloobricates');
    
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

    // Server-side rules: the first bond must be a starter, switching is only allowed
    // among unlocked companions, and unlocked companions are never dropped.
    const decision = decideCompanionUpdate(user, {
      activeCompanionId: activeCompanion,
      discoveredCompanions,
    });
    if (!decision.ok) {
      return NextResponse.json(
        { error: decision.error, code: decision.code },
        { status: decision.status }
      );
    }

    // Log the data being saved for debugging
    console.log('Saving companion data:', {
      userId,
      activeCompanionId: decision.activeCompanionId,
      discoveredCompanionsCount: decision.discoveredCompanions.length,
    });

    // Prepare the update data
    const updateData = {
      activeCompanion: { id: decision.activeCompanionId },
      discoveredCompanions: decision.discoveredCompanions,
      hasChosenCompanion: decision.hasChosenCompanion,
      updatedAt: new Date().toISOString()
    };

    // Update user document with companion data - with error handling
    try {
      const result = await libraryCollection.updateOne(
        { _id: userId, dataType: 'userAccount' },
        { $set: updateData }
      );

      if (!result) {
        throw new Error('Update operation returned no result');
      }
    } catch (updateError) {
      console.error('Error updating user companion data:', updateError);
      return NextResponse.json(
        { error: 'Failed to update user companion data', details: (updateError as Error).message },
        { status: 500 }
      );
    }

    // Fetch the updated user data to confirm changes
    let updatedUser;
    try {
      updatedUser = await libraryCollection.findOne({
        _id: userId,
        dataType: 'userAccount'
      });

      if (!updatedUser) {
        throw new Error('User data not found after update');
      }
    } catch (fetchError) {
      console.error('Error fetching updated user data:', fetchError);
      // Return a partial success - the update probably worked but we couldn't verify
      return NextResponse.json({
        message: 'Companion data likely updated but verification failed',
        user: { activeCompanion, discoveredCompanions, hasChosenCompanion }
      });
    }

    // Create response data
    const responseData = {
      activeCompanion: updatedUser.activeCompanion,
      discoveredCompanions: updatedUser.discoveredCompanions || [],
      hasChosenCompanion: updatedUser.hasChosenCompanion === true
    };

    // Store this update in the cache
    recentUpdates.set(cacheKey, {
      timestamp: Date.now(),
      data: responseData
    });
    
    // Clean up old cache entries (older than 10 minutes)
    const CACHE_MAX_AGE = 10 * 60 * 1000; // 10 minutes
    for (const [key, value] of recentUpdates.entries()) {
      if (Date.now() - value.timestamp > CACHE_MAX_AGE) {
        recentUpdates.delete(key);
      }
    }

    // Return success response
    return NextResponse.json({
      message: 'Companion data updated successfully',
      user: responseData
    });

  } catch (error) {
    // Log the detailed error information
    console.error('Critical error updating companion data:', error);
    return NextResponse.json(
      { 
        error: 'Failed to update companion data', 
        details: error instanceof Error ? error.message : String(error) 
      },
      { status: 500 }
    );
  }
} 