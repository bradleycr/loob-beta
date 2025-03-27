import { NextResponse } from 'next/server';
import { astraDb } from '@/lib/astraDB';
import { v4 as uuidv4 } from 'uuid';

// In a production app, these tokens should be stored in a database
// For simplicity in this prototype, we'll store them in memory
const pendingTokens = new Map<string, {
  userId: string,
  createdAt: Date,
  expiresAt: Date
}>();

/**
 * Generate a new authentication token for linking an Omi account
 */
export async function POST(req: Request) {
  try {
    const { userId } = await req.json();
    
    if (!userId) {
      return NextResponse.json({ 
        success: false, 
        message: 'User ID is required' 
      }, { status: 400 });
    }

    // Special case for testing
    if (userId === 'test-user-id' && process.env.NODE_ENV === 'development') {
      const token = uuidv4();
      const createdAt = new Date();
      const expiresAt = new Date(createdAt.getTime() + 10 * 60 * 1000); // 10 minutes expiry

      // Store token in memory
      pendingTokens.set(token, {
        userId,
        createdAt,
        expiresAt
      });

      return NextResponse.json({
        success: true,
        token,
        expiresAt,
        userId
      });
    }

    // Verify user exists
    const usersCollection = await astraDb.collection("usersandloobricates");
    const user = await usersCollection.findOne({ 
      _id: userId, 
      dataType: 'userAccount' 
    });

    if (!user) {
      return NextResponse.json({ 
        success: false, 
        message: 'User not found' 
      }, { status: 404 });
    }

    // Generate a new token
    const token = uuidv4();
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + 10 * 60 * 1000); // 10 minutes expiry

    // Store token in memory
    pendingTokens.set(token, {
      userId,
      createdAt,
      expiresAt
    });

    // Return token and expiry information
    return NextResponse.json({
      success: true,
      token,
      expiresAt,
      userId
    });
  } catch (error) {
    console.error('Error generating Omi auth token:', error);
    return NextResponse.json(
      { 
        success: false,
        message: 'Failed to generate authentication token' 
      },
      { status: 500 }
    );
  }
}

/**
 * Verify a token and link Omi account to Loob account
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const omiUid = searchParams.get('uid'); // Omi will append this automatically
    
    if (!omiUid) {
      return NextResponse.json({ 
        success: false, 
        error: 'Omi UID is required' 
      }, { status: 400 });
    }

    // Get the user's document
    const usersCollection = await astraDb.collection("usersandloobricates");
    const user = await usersCollection.findOne({ 
      _id: omiUid,
      dataType: 'userAccount'
    });

    if (!user) {
      return NextResponse.json({ 
        success: false, 
        error: 'User not found' 
      }, { status: 404 });
    }

    // Add the Omi UID to the user's document
    const omiDevices = user.omiDevices || [];
    if (!omiDevices.includes(omiUid)) {
      omiDevices.push(omiUid);
      await usersCollection.updateOne(
        { _id: omiUid },
        { $set: { omiDevices } }
      );
    }

    // Return success
    return NextResponse.json({
      success: true,
      message: 'Account successfully linked'
    });
  } catch (error) {
    console.error('Error linking Omi account:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Failed to link account' 
      },
      { status: 500 }
    );
  }
} 