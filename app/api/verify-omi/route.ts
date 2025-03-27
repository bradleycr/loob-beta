import { NextRequest, NextResponse } from 'next/server';
import { AstraDB } from '@datastax/astra-db-ts';

// Initialize AstraDB
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

// Utility function for handling errors
const handleError = (message: string, status: number, code: string = '') => {
  console.error(`[ERROR]: ${message}`);
  return NextResponse.json({ error: message, code }, { status });
};

export async function POST(request: NextRequest) {
  try {
    const { token } = await request.json();

    if (!token) {
      return handleError('Token is required.', 400, 'missing_token');
    }

    // Get the AstraDB collection
    const usersCollection = await astraDb.collection("usersandloobricates");
    
    // Find user by verification token
    const user = await usersCollection.findOne({ 
      omiVerificationToken: token,
      dataType: 'userAccount'
    });

    if (!user) {
      return handleError('Invalid or expired token.', 400, 'invalid_token');
    }

    // Check if token has expired
    const tokenExpiry = new Date(user.omiVerificationTokenExpiry);
    if (tokenExpiry < new Date()) {
      return handleError('Verification token has expired.', 400, 'expired_token');
    }

    // Get the pending Omi UID
    const pendingOmiUid = user.pendingOmiUid;
    
    if (!pendingOmiUid) {
      return handleError('No pending Omi account found to link.', 400, 'no_pending_omi');
    }

    // Update user with Omi UID and remove verification tokens
    await usersCollection.updateOne(
      { _id: user._id },
      { 
        $set: { 
          omiUid: pendingOmiUid 
        },
        $unset: { 
          omiVerificationToken: "",
          omiVerificationTokenExpiry: "",
          pendingOmiUid: ""
        }
      }
    );

    // Return success
    return NextResponse.json({ 
      success: true,
      message: 'Omi account successfully linked.'
    });
  } catch (error) {
    console.error('Error verifying Omi token:', error);
    return handleError(
      'An unexpected error occurred. Please try again later.', 
      500, 
      'server_error'
    );
  }
} 