import { NextRequest, NextResponse } from 'next/server';
import { AstraDB } from '@datastax/astra-db-ts';
import { sendEmail } from '@/lib/emailUtils';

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

// Generate a random verification code
const generateVerificationCode = (): string => {
  return Math.floor(100000 + Math.random() * 900000).toString().substring(0, 4);
};

// Email template for Omi verification code
const verificationCodeEmailTemplate = (
  username: string,
  verificationCode: string
) => `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Your Omi Account Verification Code</title>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Comfortaa:wght@400;500;600;700&display=swap');
      
      @media (prefers-color-scheme: dark) {
        .email-container { background-color: #0F0F0F !important; }
        .email-body { background-color: #1A1A1A !important; color: #FFFFFF !important; }
        .email-content { color: #FFFFFF !important; }
        .code-box { background-color: #2A2A2A !important; color: #f9a8d4 !important; }
        .note-box { background-color: #2A2A2A !important; }
        .note-text { color: rgba(255, 255, 255, 0.7) !important; }
        .footer-text { color: #f9a8d4 !important; }
      }
    </style>
  </head>
  <body style="margin: 0; padding: 0; font-family: 'Comfortaa', 'Nunito', 'Quicksand', sans-serif;">
    <div class="email-container" style="max-width: 600px; margin: 0 auto; color: #FFFFFF; background-color: #0F0F0F; padding: 20px; border-radius: 15px;">
      <div style="text-align: center; margin-bottom: 1rem;">
        <img src="https://loob.space/LoobLogo.png" alt="Loob Logo" style="width: 100px; height: auto;" />
      </div>
      <div style="background: linear-gradient(-45deg, #ffb88c, #ff9a9e, #fad0c4, #ffd1ff); padding: 2rem; border-radius: 10px 10px 0 0; text-align: center;">
        <h1 style="color: #1a1a1a; margin: 0; font-size: 2rem; font-weight: 900;">Verification Code</h1>
      </div>
      
      <div class="email-body" style="background-color: #1A1A1A; padding: 2rem; border-radius: 0 0 10px 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.3); color: #FFFFFF;">
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">Hey ${username},</p>
        
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">To link your Omi account to your Loob account, please use the verification code below:</p>
        
        <div class="code-box" style="background-color: #2A2A2A; border-radius: 8px; padding: 20px; margin: 2rem 0; text-align: center; font-family: monospace; font-size: 2rem; font-weight: bold; letter-spacing: 0.5rem; color: #f9a8d4;">
          ${verificationCode}
        </div>
        
        <p class="email-content" style="margin-bottom: 1rem; line-height: 1.6; color: #FFFFFF;">Enter this code in the Omi app to complete the account linking process.</p>
        
        <div class="note-box" style="background-color: #2A2A2A; border-radius: 8px; padding: 1rem; margin-top: 2rem;">
          <p class="note-text" style="margin: 0; font-size: 0.85rem; color: rgba(255, 255, 255, 0.7);">This code will expire in 15 minutes for security reasons. If you didn't request this code, you can safely ignore this email.</p>
        </div>
      </div>
      
      <div style="text-align: center; padding-top: 2rem;">
        <p class="footer-text" style="margin: 0 0 0.5rem 0; font-size: 0.8rem; color: #f9a8d4;">© ${new Date().getFullYear()} Loob</p>
      </div>
    </div>
  </body>
  </html>
`;

// Helper function for safely getting the base URL
function getBaseUrl(request: NextRequest): string {
  // Always use the production URL with www subdomain and https protocol
  return 'https://www.loob.club';
}

export async function POST(request: NextRequest) {
  try {
    const { username, omiUid } = await request.json();

    if (!username) {
      return handleError('Username is required.', 400, 'missing_username');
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

    // For security, don't reveal if the username exists or not
    const genericSuccessMessage = { 
      success: true, 
      message: 'If your username exists in our system, we will send you a verification code.' 
    };

    // If no user found, still return a success response for security
    if (!user) {
      console.warn(`Attempted verification for non-existent username: ${username}`);
      return NextResponse.json(genericSuccessMessage);
    }

    // Check if user already has an Omi account linked
    if (user.omiUid) {
      console.log(`User ${username} already has Omi account ${user.omiUid} linked`);
      
      // If the same UID is trying to link again, return a message
      if (user.omiUid === omiUid) {
        return NextResponse.json({
          success: true,
          alreadyLinked: true,
          message: 'This Loob account is already linked with your Omi account.'
        });
      }
      
      // If a different UID is trying to link, we'll allow it but warn them
      return NextResponse.json({
        success: true,
        hasExistingLink: true,
        message: 'This Loob account is already linked to a different Omi account. Continuing will replace the existing link.'
      });
    }

    // Generate verification code and set expiry time (15 minutes from now)
    const verificationCode = generateVerificationCode();
    const verificationCodeExpiry = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    // Store the code and Omi UID in the database with an expiration time
    await usersCollection.updateOne(
      { _id: user._id },
      { 
        $set: { 
          omiVerificationCode: verificationCode, 
          omiVerificationCodeExpiry: verificationCodeExpiry.toISOString(),
          pendingOmiUid: omiUid
        } 
      }
    );

    // Use the email utility to send the verification code
    try {
      await sendEmail({
        to: user.email,
        subject: 'Your Omi Account Verification Code',
        html: verificationCodeEmailTemplate(user.pseudonym, verificationCode)
      });
    } catch (emailError) {
      console.error('Failed to send verification code email:', emailError);
      return handleError(
        'Failed to send the verification code. Please try again in a few minutes.', 
        500, 
        'email_failed'
      );
    }

    return NextResponse.json(genericSuccessMessage);
  } catch (error) {
    console.error('Verification code error:', error);
    return handleError(
      'An unexpected error occurred. Please try again later.', 
      500, 
      'server_error'
    );
  }
} 