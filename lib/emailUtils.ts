import { Resend } from 'resend';

// Initialize Resend with the API key
const resend = new Resend(process.env.RESEND_API_KEY || 're_79XnPBcy_8U3hM4R7eE651PC39VC1iK4M');

// Standard email templates
export const passwordResetEmailTemplate = (
  username: string,
  resetUrl: string
) => `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Reset Your Loob Password</title>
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
        <h1 style="color: #1a1a1a; margin: 0; font-size: 2rem; font-weight: 900;">Loob Password Reset</h1>
      </div>
      
      <div class="email-body" style="background-color: #1A1A1A; padding: 2rem; border-radius: 0 0 10px 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.3); color: #FFFFFF;">
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">Hey ${username},</p>
        
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">Someone (hopefully you) requested to reset your Loob password. If that wasn't you, just ignore this email and carry on with your frictionless burns.</p>
        
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">Ready to get back into Loob? Click the magical reset button below:</p>
        
        <div style="text-align: center; margin: 2rem 0;">
          <a href="${resetUrl}" style="background: linear-gradient(-45deg, #ffb88c, #ff9a9e, #fad0c4, #ffd1ff); color: #1a1a1a; text-decoration: none; padding: 14px 32px; border-radius: 50px; font-weight: bold; display: inline-block; font-size: 16px; text-align: center; box-shadow: 0 4px 8px rgba(0,0,0,0.2);">Reset Password</a>
        </div>
        
        <p class="email-content" style="margin-bottom: 0.5rem; line-height: 1.6; color: #FFFFFF;">Or copy and paste this link if you're more of a copy-paste person:</p>
        
        <p class="url-box" style="background-color: #2A2A2A; padding: 15px; border-radius: 8px; word-break: break-all; font-size: 14px; margin-bottom: 1.5rem; color: #f9a8d4;">${resetUrl}</p>
        
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">This link expires in 1 hour – about the time it takes to decide which burn outfit to wear.</p>
        
        <div class="note-box" style="background-color: #2A2A2A; padding: 15px; border-radius: 8px; margin-bottom: 1.5rem;">
          <p class="note-text" style="margin: 0; color: rgba(255, 255, 255, 0.7); font-size: 14px; line-height: 1.6;">
            <strong>Note:</strong> This inbox is not monitored. Please don't reply to this email – it'll vanish into the ether like last year's burn memories.
          </p>
        </div>
        
        <p class="email-content" style="line-height: 1.6; color: #FFFFFF;">Burn bright,</p>
        <p class="email-content" style="line-height: 1.6; margin-bottom: 0; color: #FFFFFF;">The Loob Team ✨</p>
      </div>
      
      <div style="text-align: center; padding-top: 1.5rem;">
        <p class="footer-text" style="color: #f9a8d4; font-size: 14px;">Loob - frictionless burns</p>
      </div>
    </div>
  </body>
  </html>
`;

// Email sending function
export const sendEmail = async ({
  to,
  subject,
  html,
  from = 'Loob <no-reply@loob.space>'
}: {
  to: string;
  subject: string;
  html: string;
  from?: string;
}) => {
  try {
    const { data, error } = await resend.emails.send({
      from,
      to,
      subject,
      html,
      // Add a reply-to address that's monitored if needed
      // reply_to: 'support@loob.space',
    });

    if (error) {
      console.error('Error sending email:', error);
      throw new Error(`Failed to send email: ${error.message}`);
    }

    return { success: true, data };
  } catch (error) {
    console.error('Email sending error:', error);
    throw error;
  }
};

export default {
  passwordResetEmailTemplate,
  sendEmail,
};