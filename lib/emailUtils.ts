import { Resend } from 'resend';

// Initialize Resend with the API key
const resend = new Resend(process.env.RESEND_API_KEY || 're_79XnPBcy_8U3hM4R7eE651PC39VC1iK4M');

// Standard email templates
export const passwordResetEmailTemplate = (
  username: string,
  resetUrl: string
) => `
  <div style="font-family: 'Comfortaa', 'Nunito', 'Quicksand', sans-serif; max-width: 600px; margin: 0 auto; color: #333; background-color: #0F0F0F; padding: 20px; border-radius: 15px;">
    <div style="background: linear-gradient(-45deg, #ffb88c, #ff9a9e, #fad0c4, #ffd1ff); padding: 2rem; border-radius: 10px 10px 0 0; text-align: center;">
      <h1 style="color: #1a1a1a; margin: 0; font-size: 2rem; font-weight: 900;">Loob Password Reset</h1>
    </div>
    
    <div style="background-color: #1A1A1A; padding: 2rem; border-radius: 0 0 10px 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.3); color: #FFFFFF;">
      <p style="margin-bottom: 1.5rem; line-height: 1.6;">Hey ${username},</p>
      
      <p style="margin-bottom: 1.5rem; line-height: 1.6;">Someone (hopefully you) requested to reset your Loob password. If that wasn't you, just ignore this email and carry on with your frictionless burns.</p>
      
      <p style="margin-bottom: 1.5rem; line-height: 1.6;">Ready to get back into Loob? Click the magical reset button below:</p>
      
      <div style="text-align: center; margin: 2rem 0;">
        <a href="${resetUrl}" style="background: linear-gradient(-45deg, #ffb88c, #ff9a9e, #fad0c4, #ffd1ff); color: #1a1a1a; text-decoration: none; padding: 14px 32px; border-radius: 50px; font-weight: bold; display: inline-block; font-size: 16px; text-align: center; box-shadow: 0 4px 8px rgba(0,0,0,0.2);">Reset Password</a>
      </div>
      
      <p style="margin-bottom: 0.5rem; line-height: 1.6;">Or copy and paste this link if you're more of a copy-paste person:</p>
      
      <p style="background-color: #2A2A2A; padding: 15px; border-radius: 8px; word-break: break-all; font-size: 14px; margin-bottom: 1.5rem; color: #f9a8d4;">${resetUrl}</p>
      
      <p style="margin-bottom: 1.5rem; line-height: 1.6;">This link expires in 1 hour – about the time it takes to decide which burn outfit to wear.</p>
      
      <div style="background-color: #2A2A2A; padding: 15px; border-radius: 8px; margin-bottom: 1.5rem;">
        <p style="margin: 0; color: rgba(255, 255, 255, 0.7); font-size: 14px; line-height: 1.6;">
          <strong>Note:</strong> This inbox is not monitored. Please don't reply to this email – it'll vanish into the ether like last year's burn memories.
        </p>
      </div>
      
      <p style="line-height: 1.6;">Burn bright,</p>
      <p style="line-height: 1.6; margin-bottom: 0;">The Loob Team</p>
    </div>
    
    <div style="text-align: center; padding-top: 1.5rem; color: #f9a8d4; font-size: 14px;">
      <p>Loob - frictionless burns</p>
    </div>
  </div>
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