import { NextRequest, NextResponse } from 'next/server';
import { AstraDB } from '@datastax/astra-db-ts';
import { randomBytes } from 'crypto';
import { sendEmail, passwordResetEmailTemplate } from '../../../../lib/emailUtils';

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

// Generate a secure random token
const generateResetToken = (): string => {
  return randomBytes(32).toString('hex');
};

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();

    if (!email) {
      return handleError('Email is required.', 400, 'missing_email');
    }

    const usersCollection = await getUsersCollection();
    
    // Find user by email
    const user = await usersCollection.findOne({ 
      email: email.trim(),
      dataType: 'userAccount'
    });

    // For security, don't reveal if the email exists or not
    const genericSuccessMessage = { 
      success: true, 
      message: 'If your email exists in our system, we will send you reset instructions.' 
    };

    // If no user found, still return a success response
    if (!user) {
      return NextResponse.json(genericSuccessMessage);
    }

    // Generate reset token and expiry time (1 hour from now)
    const resetToken = generateResetToken();
    const resetTokenExpiry = new Date(Date.now() + 3600000); // 1 hour

    // Update user with reset token and expiry
    await usersCollection.updateOne(
      { _id: user._id },
      { 
        $set: { 
          resetToken, 
          resetTokenExpiry: resetTokenExpiry.toISOString() 
        } 
      }
    );

    // Create reset URL
    const origin = request.headers.get('origin') || 'https://loob.space';
    const resetUrl = `${origin}/reset-password?token=${resetToken}`;

    // Use the email utility to send the reset email
    try {
      await sendEmail({
        to: email,
        subject: 'Reset your Loob password ✨',
        html: passwordResetEmailTemplate(user.pseudonym || 'friend', resetUrl)
      });
    } catch (emailError) {
      console.error('Failed to send password reset email:', emailError);
      return handleError(
        'Our email carrier pigeons are taking a dust bath right now. Please try again in a few minutes!', 
        500, 
        'email_failed'
      );
    }

    return NextResponse.json(genericSuccessMessage);
  } catch (error) {
    console.error('Forgot password error:', error);
    return handleError(
      'Oops! Looks like our servers are having a moment. Please try again when the dust settles.', 
      500, 
      'server_error'
    );
  }
} 