import { NextRequest, NextResponse } from 'next/server';
import { AstraDB } from '@datastax/astra-db-ts';
import bcrypt from 'bcryptjs';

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

// Utility function to get the users collection
const getUsersCollection = async () => {
  return await astraDb.collection('usersandloobricates');
};

export async function POST(request: NextRequest) {
  try {
    const { token, password } = await request.json();

    if (!token || !password) {
      return handleError('Both the magic token and your new password are required.', 400, 'missing_fields');
    }

    if (password.length < 8) {
      return handleError('Your password needs to be at least 8 characters long. Add a bit more dust to it!', 400, 'invalid_password');
    }

    const usersCollection = await getUsersCollection();
    
    // Find user by reset token
    const user = await usersCollection.findOne({ 
      resetToken: token,
      dataType: 'userAccount'
    });

    if (!user) {
      return handleError('Hmm, this reset link seems to have drifted away into the playa. Please request a new one.', 400, 'invalid_token');
    }

    // Check if token has expired
    if (user.resetTokenExpiry && new Date(user.resetTokenExpiry) < new Date()) {
      return handleError('This reset link has expired like yesterday\'s ice. Please request a fresh one!', 400, 'token_expired');
    }

    // Hash the new password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Update user with new password and remove reset token
    await usersCollection.updateOne(
      { _id: user._id },
      { 
        $set: { password: hashedPassword },
        $unset: { resetToken: "", resetTokenExpiry: "" }
      }
    );

    return NextResponse.json({ 
      success: true, 
      message: 'Password successfully reset! ✨ You\'re all set to log in and continue your frictionless burn experience.' 
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return handleError('Looks like our servers got caught in a dust storm. Please try again when the winds settle.', 500, 'server_error');
  }
} 