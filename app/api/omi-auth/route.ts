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
 * Link Omi account to Loob account
 */
export async function POST(req: Request) {
  try {
    const { userId, omiUid } = await req.json();
    
    if (!userId || !omiUid) {
      return NextResponse.json({ 
        success: false, 
        message: 'User ID and Omi UID are required' 
      }, { status: 400 });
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

    // Add the Omi UID to the user's document
    const omiDevices = user.omiDevices || [];
    if (!omiDevices.includes(omiUid)) {
      omiDevices.push(omiUid);
      await usersCollection.updateOne(
        { _id: userId },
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
        message: 'Failed to link account' 
      },
      { status: 500 }
    );
  }
}

/**
 * Check if an Omi UID is already linked to a Loob account
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const omiUid = searchParams.get('uid');
    
    if (!omiUid) {
      return NextResponse.json({ 
        success: false, 
        error: 'Omi UID is required' 
      }, { status: 400 });
    }

    // Get the user's document
    const usersCollection = await astraDb.collection("usersandloobricates");
    const user = await usersCollection.findOne({ 
      "dataType": "userAccount",
      "omiDevices": { $contains: omiUid }
    });

    if (!user) {
      return NextResponse.json({ 
        success: false, 
        error: 'No Loob account found for this Omi device' 
      }, { status: 404 });
    }

    // Return success
    return NextResponse.json({
      success: true,
      message: 'Omi account is already linked to a Loob account'
    });
  } catch (error) {
    console.error('Error checking Omi account link:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Failed to check account link' 
      },
      { status: 500 }
    );
  }
} 