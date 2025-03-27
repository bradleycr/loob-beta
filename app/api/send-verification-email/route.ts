import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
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

// Helper function for safely getting the base URL
function getBaseUrl(request: NextRequest): string {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) return appUrl;
  
  // Fallback to request origin or default production URL
  const origin = request.headers.get('origin');
  return origin || 'https://loob.club';
}

// Email template for Omi verification
const omiVerificationEmailTemplate = (
  username: string,
  verificationUrl: string
) => `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Verify Your Omi Account Link</title>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Comfortaa:wght@400;500;600;700&display=swap');
      
      @media (prefers-color-scheme: dark) {
        .email-container { background-color: #0F0F0F !important; }
        .email-body { background-color: #1A1A1A !important; color: #FFFFFF !important; }
        .email-content { color: #FFFFFF !important; }
        .note-box { background-color: #2A2A2A !important; }
        .note-text { color: rgba(255, 255, 255, 0.7) !important; }
        .url-box { background-color: #2A2A2A !important; color: #f9a8d4 !important; }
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
        <h1 style="color: #1a1a1a; margin: 0; font-size: 2rem; font-weight: 900;">Verify Omi Account Link</h1>
      </div>
      
      <div class="email-body" style="background-color: #1A1A1A; padding: 2rem; border-radius: 0 0 10px 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.3); color: #FFFFFF;">
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">Hey ${username},</p>
        
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">We received a request to link your Omi account to your Loob account. To complete this process, please click the button below:</p>
        
        <div style="text-align: center; margin: 2rem 0;">
          <a href="${verificationUrl}" style="background: linear-gradient(to right, #f9a8d4, #fd7e14); color: white; padding: 12px 24px; text-decoration: none; border-radius: 10px; font-weight: bold; display: inline-block; text-align: center;">Verify Account Link</a>
        </div>
        
        <p class="email-content" style="margin-bottom: 1rem; line-height: 1.6; color: #FFFFFF;">Or copy and paste this URL into your browser:</p>
        
        <div class="url-box" style="background-color: #2A2A2A; border-radius: 8px; padding: 12px; margin-bottom: 1.5rem; word-break: break-all; font-family: monospace; font-size: 0.8rem; color: #f9a8d4;">
          ${verificationUrl}
        </div>
        
        <div class="note-box" style="background-color: #2A2A2A; border-radius: 8px; padding: 1rem; margin-top: 2rem;">
          <p class="note-text" style="margin: 0; font-size: 0.85rem; color: rgba(255, 255, 255, 0.7);">This link will expire in 1 hour for security reasons. If you didn't request this link, you can safely ignore this email.</p>
        </div>
      </div>
      
      <div style="text-align: center; padding-top: 2rem;">
        <p class="footer-text" style="margin: 0 0 0.5rem 0; font-size: 0.8rem; color: #f9a8d4;">© ${new Date().getFullYear()} Loob</p>
      </div>
    </div>
  </body>
  </html>
`;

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
      message: 'If your username exists in our system, we will send you a verification email.' 
    };

    // If no user found, still return a success response for security
    if (!user) {
      console.warn(`Attempted verification for non-existent username: ${username}`);
      return NextResponse.json(genericSuccessMessage);
    }

    // Generate verification token and expiry time (1 hour from now)
    const verificationToken = uuidv4();
    const verificationTokenExpiry = new Date(Date.now() + 3600000); // 1 hour

    // Store the token and Omi UID in the database with an expiration time
    await usersCollection.updateOne(
      { _id: user._id },
      { 
        $set: { 
          omiVerificationToken: verificationToken, 
          omiVerificationTokenExpiry: verificationTokenExpiry.toISOString(),
          pendingOmiUid: omiUid
        } 
      }
    );

    // Create verification URL
    const baseUrl = getBaseUrl(request);
    const verificationUrl = `${baseUrl}/verify-omi?token=${verificationToken}`;

    // Use the email utility to send the verification email
    try {
      await sendEmail({
        to: user.email,
        subject: 'Verify Your Omi Account Link',
        html: omiVerificationEmailTemplate(user.pseudonym, verificationUrl)
      });
    } catch (emailError) {
      console.error('Failed to send verification email:', emailError);
      return handleError(
        'Failed to send the verification email. Please try again in a few minutes.', 
        500, 
        'email_failed'
      );
    }

    return NextResponse.json(genericSuccessMessage);
  } catch (error) {
    console.error('Verification email error:', error);
    return handleError(
      'An unexpected error occurred. Please try again later.', 
      500, 
      'server_error'
    );
  }
} 