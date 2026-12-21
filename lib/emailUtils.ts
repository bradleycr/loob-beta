// Emails (password resets, magic sign-in links, verification codes, Loobrary nudges) are sent
// with the Gmail API when LOOB_GMAIL_* credentials are configured, or else with Resend's HTTP
// API. Same shape as foresight-matchmaker: mailConfigured() decides whether a real transport
// exists, sends time out after 8 s, one retry on timeout/5xx, and 429 means quota — stop, don't
// retry. Set credentials in .env.local / your Vercel project. Never hardcode keys here.

const RESEND_API = 'https://api.resend.com/emails';
const SEND_TIMEOUT_MS = 8_000;
const RETRY_WAIT_MS = 400;

const getGmailConfig = () => {
  const clientId = process.env.LOOB_GMAIL_CLIENT_ID;
  const clientSecret = process.env.LOOB_GMAIL_CLIENT_SECRET;
  const refreshToken = process.env.LOOB_GMAIL_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) return null;
  return {
    clientId,
    clientSecret,
    refreshToken,
    from: process.env.LOOB_GMAIL_FROM || 'bradroyes@gmail.com',
  };
};

/** True when at least one real mail transport is configured (Gmail API or Resend). */
export function mailConfigured(): boolean {
  return Boolean(getGmailConfig() || process.env.RESEND_API_KEY?.trim());
}

/** Which transport sendEmail will try first: 'gmail', 'resend', or null when unconfigured. */
export function mailTransport(): 'gmail' | 'resend' | null {
  if (getGmailConfig()) return 'gmail';
  if (process.env.RESEND_API_KEY?.trim()) return 'resend';
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendViaResend({
  to,
  subject,
  html,
  from,
}: {
  to: string;
  subject: string;
  html: string;
  from: string;
}) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) throw new Error('Resend is not configured: set RESEND_API_KEY.');

  const payload = JSON.stringify({ from, to: [to], subject, html });

  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
    try {
      const res = await fetch(RESEND_API, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'User-Agent': 'loob/mail',
        },
        body: payload,
        signal: controller.signal,
        cache: 'no-store',
      });
      const detail = await res.text().catch(() => '');
      if (res.ok) {
        let data: unknown = null;
        try { data = detail ? JSON.parse(detail) : null; } catch { /* non-JSON ok body */ }
        return { success: true as const, data, provider: 'resend' as const };
      }
      if (res.status === 429) {
        // Daily quota — don't retry, so a drip can stop cleanly.
        throw new Error(`Resend quota exceeded (429): ${detail.slice(0, 300)}`);
      }
      const retryable = res.status >= 500 || res.status === 408;
      if (retryable && attempt < 2) {
        await sleep(RETRY_WAIT_MS);
        continue;
      }
      throw new Error(`Resend rejected (${res.status}): ${detail.slice(0, 300)}`);
    } catch (error) {
      const aborted = (error as { name?: string })?.name === 'AbortError';
      if ((aborted || (error as { name?: string })?.name === 'TypeError') && attempt < 2) {
        await sleep(RETRY_WAIT_MS);
        continue;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Resend send failed after retry.');
}

const wrapBase64 = (value: string) => value.replace(/(.{76})/g, '$1\r\n');

const sendViaGmail = async ({
  to,
  subject,
  html,
  from,
}: {
  to: string;
  subject: string;
  html: string;
  from: string;
}) => {
  const config = getGmailConfig();
  if (!config) throw new Error('Gmail sending is not configured.');

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
    cache: 'no-store',
  });
  if (!tokenResponse.ok) {
    throw new Error(`Gmail token refresh failed (${tokenResponse.status}).`);
  }
  const tokenData = (await tokenResponse.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error('Gmail token refresh returned no access token.');
  }

  const mime = [
    `From: Loob <${from}>`,
    `To: <${to}>`,
    `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(Buffer.from(html, 'utf8').toString('base64')),
  ].join('\r\n');

  const sendResponse = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: Buffer.from(mime, 'utf8').toString('base64url') }),
    cache: 'no-store',
  });
  const sendText = await sendResponse.text();
  if (!sendResponse.ok) {
    throw new Error(`Gmail send failed (${sendResponse.status}): ${sendText.slice(0, 300)}`);
  }
  return { success: true as const, data: sendText ? JSON.parse(sendText) : null, provider: 'gmail' as const };
};

// Standard email templates
export const magicLinkEmailTemplate = (
  username: string,
  signInUrl: string
) => {
  const logoUrl = `${new URL(signInUrl).origin}/LoobLogo.png`;
  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sign in to Loob</title>
  </head>
  <body style="margin: 0; padding: 0; font-family: 'Comfortaa', 'Nunito', 'Quicksand', sans-serif;">
    <div style="max-width: 600px; margin: 0 auto; color: #FFFFFF; background-color: #0F0F0F; padding: 20px; border-radius: 15px;">
      <div style="text-align: center; margin-bottom: 1rem;">
        <img src="${logoUrl}" alt="Loob Logo" style="width: 100px; height: auto;" />
      </div>
      <div style="background: linear-gradient(-45deg, #ffb88c, #ff9a9e, #fad0c4, #ffd1ff); padding: 2rem; border-radius: 10px 10px 0 0; text-align: center;">
        <h1 style="color: #1a1a1a; margin: 0; font-size: 2rem; font-weight: 900;">Your Sign-in Link</h1>
      </div>

      <div style="background-color: #1A1A1A; padding: 2rem; border-radius: 0 0 10px 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.3); color: #FFFFFF;">
        <p style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">Hey ${username},</p>

        <p style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">Tap the button below to sign in to Loob. No password needed.</p>

        <div style="text-align: center; margin: 2rem 0;">
          <a href="${signInUrl}" style="background: linear-gradient(-45deg, #ffb88c, #ff9a9e, #fad0c4, #ffd1ff); color: #1a1a1a; text-decoration: none; padding: 14px 32px; border-radius: 50px; font-weight: bold; display: inline-block; font-size: 16px; text-align: center; box-shadow: 0 4px 8px rgba(0,0,0,0.2);">Sign in to Loob</a>
        </div>

        <p style="margin-bottom: 0.5rem; line-height: 1.6; color: #FFFFFF;">Or copy and paste this link:</p>

        <p style="background-color: #2A2A2A; padding: 15px; border-radius: 8px; word-break: break-all; font-size: 14px; margin-bottom: 1.5rem; color: #f9a8d4;">${signInUrl}</p>

        <p style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">This link works once and expires in 15 minutes.</p>

        <div style="background-color: #2A2A2A; padding: 15px; border-radius: 8px; margin-bottom: 1.5rem;">
          <p style="margin: 0; color: rgba(255, 255, 255, 0.7); font-size: 14px; line-height: 1.6;">
            <strong>Note:</strong> If you didn't ask for this link, just ignore this email — nothing changes.
          </p>
        </div>

        <p style="line-height: 1.6; color: #FFFFFF;">See you inside,</p>
        <p style="line-height: 1.6; margin-bottom: 0; color: #FFFFFF;">The Loob Team ✨</p>
      </div>

      <div style="text-align: center; padding-top: 1.5rem;">
        <p style="color: #f9a8d4; font-size: 14px;">Loob - resource-sharing companions for real communities</p>
      </div>
    </div>
  </body>
  </html>
`;
};

export const passwordResetEmailTemplate = (
  username: string,
  resetUrl: string
) => {
  const logoUrl = `${new URL(resetUrl).origin}/LoobLogo.png`;
  return `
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
        <img src="${logoUrl}" alt="Loob Logo" style="width: 100px; height: auto;" />
      </div>
      <div style="background: linear-gradient(-45deg, #ffb88c, #ff9a9e, #fad0c4, #ffd1ff); padding: 2rem; border-radius: 10px 10px 0 0; text-align: center;">
        <h1 style="color: #1a1a1a; margin: 0; font-size: 2rem; font-weight: 900;">Loob Password Reset</h1>
      </div>
      
      <div class="email-body" style="background-color: #1A1A1A; padding: 2rem; border-radius: 0 0 10px 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.3); color: #FFFFFF;">
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">Hey ${username},</p>
        
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">Someone (hopefully you) requested to reset your Loob password. If that wasn't you, just ignore this email — nothing changes.</p>
        
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">Ready to get back into Loob? Use the button below to choose a new password:</p>
        
        <div style="text-align: center; margin: 2rem 0;">
          <a href="${resetUrl}" style="background: linear-gradient(-45deg, #ffb88c, #ff9a9e, #fad0c4, #ffd1ff); color: #1a1a1a; text-decoration: none; padding: 14px 32px; border-radius: 50px; font-weight: bold; display: inline-block; font-size: 16px; text-align: center; box-shadow: 0 4px 8px rgba(0,0,0,0.2);">Reset Password</a>
        </div>
        
        <p class="email-content" style="margin-bottom: 0.5rem; line-height: 1.6; color: #FFFFFF;">Or copy and paste this link if you're more of a copy-paste person:</p>
        
        <p class="url-box" style="background-color: #2A2A2A; padding: 15px; border-radius: 8px; word-break: break-all; font-size: 14px; margin-bottom: 1.5rem; color: #f9a8d4;">${resetUrl}</p>
        
        <p class="email-content" style="margin-bottom: 1.5rem; line-height: 1.6; color: #FFFFFF;">This link expires in 1 hour.</p>
        
        <div class="note-box" style="background-color: #2A2A2A; padding: 15px; border-radius: 8px; margin-bottom: 1.5rem;">
          <p class="note-text" style="margin: 0; color: rgba(255, 255, 255, 0.7); font-size: 14px; line-height: 1.6;">
            <strong>Note:</strong> This inbox is not monitored, so please don't reply to this email.
          </p>
        </div>
        
        <p class="email-content" style="line-height: 1.6; color: #FFFFFF;">See you inside,</p>
        <p class="email-content" style="line-height: 1.6; margin-bottom: 0; color: #FFFFFF;">The Loob Team ✨</p>
      </div>
      
      <div style="text-align: center; padding-top: 1.5rem;">
        <p class="footer-text" style="color: #f9a8d4; font-size: 14px;">Loob — companions and shared things for real communities</p>
      </div>
    </div>
  </body>
  </html>
`;
};

// Email sending function
export const sendEmail = async ({
  to,
  subject,
  html,
  from = process.env.EMAIL_FROM || 'Loob <no-reply@loob.space>'
}: {
  to: string;
  subject: string;
  html: string;
  from?: string;
}) => {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const gmail = getGmailConfig();
  if (gmail) {
    try {
      return await sendViaGmail({ to, subject, html, from: gmail.from });
    } catch (error) {
      console.error('Gmail sending failed, falling back to Resend:', error);
      if (!hasResend) throw error;
    }
  }

  if (!hasResend) {
    throw new Error('Email is not configured: set LOOB_GMAIL_* or RESEND_API_KEY in the environment.');
  }
  try {
    return await sendViaResend({ to, subject, html, from });
  } catch (error) {
    console.error('Email sending error:', error);
    throw error;
  }
};

export default {
  passwordResetEmailTemplate,
  sendEmail,
};