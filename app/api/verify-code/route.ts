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
    const { username, code, omiUid } = await request.json();

    if (!username || !code) {
      return handleError('Username and verification code are required.', 400, 'missing_fields');
    }

    if (!omiUid) {
      return handleError('Omi UID is required.', 400, 'missing_omi_uid');
    }

    // Get the AstraDB collection
    const usersCollection = await astraDb.collection("usersandloobricates");
    
    // Find user by username
    const user = await usersCollection.findOne({ 
      pseudonym: username.trim(),
      dataType: 'userAccount'
    });

    if (!user) {
      return handleError('User not found.', 404, 'user_not_found');
    }

    // Check if the verification code is valid
    if (!user.omiVerificationCode || user.omiVerificationCode !== code) {
      return handleError('Invalid verification code.', 400, 'invalid_code');
    }

    // Check if code has expired
    if (user.omiVerificationCodeExpiry) {
      const expiryTime = new Date(user.omiVerificationCodeExpiry);
      if (expiryTime < new Date()) {
        return handleError('Verification code has expired.', 400, 'expired_code');
      }
    }

    // Check if the pending omiUid matches the one supplied
    if (user.pendingOmiUid !== omiUid) {
      return handleError('Omi ID mismatch.', 400, 'omi_uid_mismatch');
    }

    // Link the Omi account and remove the verification data
    await usersCollection.updateOne(
      { _id: user._id },
      { 
        $set: { 
          omiUid: user.pendingOmiUid
        },
        $unset: { 
          omiVerificationCode: "",
          omiVerificationCodeExpiry: "",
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
    console.error('Error verifying code:', error);
    return handleError(
      'An unexpected error occurred. Please try again later.', 
      500, 
      'server_error'
    );
  }
} 