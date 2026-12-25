// Emails (magic sign-in links, verification codes, Loobrary nudges) are sent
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
  text,
  from,
}: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from: string;
}) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) throw new Error('Resend is not configured: set RESEND_API_KEY.');

  const payload = JSON.stringify({
    from,
    to: [to],
    subject,
    html,
    ...(text ? { text } : {}),
  });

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

const encodeBase64 = (value: string) =>
  wrapBase64(Buffer.from(value, 'utf8').toString('base64'));

function buildMime({
  to,
  subject,
  html,
  text,
  from,
}: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from: string;
}) {
  const headers = [
    `From: Loob <${from}>`,
    `To: <${to}>`,
    `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
  ];

  if (!text) {
    return [
      ...headers,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      encodeBase64(html),
    ].join('\r\n');
  }

  const boundary = `loob-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return [
    ...headers,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBase64(text),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBase64(html),
    `--${boundary}--`,
  ].join('\r\n');
}

const sendViaGmail = async ({
  to,
  subject,
  html,
  text,
  from,
}: {
  to: string;
  subject: string;
  html: string;
  text?: string;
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

  const mime = buildMime({ to, subject, html, text, from });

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
export const MAGIC_LINK_EMAIL_SUBJECT = 'Your sign-in link for Loob';

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const EMAIL_FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const EMAIL_MONO_STACK =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";

// Email copy is intentionally emoji-free. Strip emojis from an account's display
// name too, so a recipient never sees one in the greeting.
const cleanEmailName = (username: string) => {
  const cleaned = (username || '')
    .replace(
      /[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Regional_Indicator}\p{Emoji_Modifier}\uFE0F\u200D\u20E3]/gu,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'there';
};

export const magicLinkEmailTemplate = (
  username: string,
  signInUrl: string,
  signInCode?: string
) => {
  const { origin } = new URL(signInUrl);
  const safeUsername = escapeHtml(cleanEmailName(username));
  const safeSignInUrl = escapeHtml(signInUrl);
  const safeOrigin = escapeHtml(origin);
  const safeLogoUrl = escapeHtml(`${origin}/LoobLogo.png`);
  const safeCode = signInCode ? escapeHtml(signInCode) : '';
  const codeHtml = safeCode
    ? `<div style="margin-top:18px;padding:14px 16px;border-radius:12px;background-color:#191919;border:1px solid #2A2A2A;">
                <p style="margin:0 0 6px;mso-line-height-rule:exactly;font-family:${EMAIL_FONT_STACK};font-size:11px;line-height:16px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#A1A1AA;">Or enter this code on the sign-in screen</p>
                <p style="margin:0;mso-line-height-rule:exactly;font-family:${EMAIL_MONO_STACK};font-size:28px;line-height:34px;font-weight:700;letter-spacing:0.24em;color:#FFFFFF;">${safeCode}</p>
              </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light only">
  <title>Sign in to Loob</title>
  <style>
    @media only screen and (max-width: 620px) {
      .email-outer { padding: 20px 12px !important; }
      .email-card { border-radius: 20px !important; }
      .email-pad { padding-left: 24px !important; padding-right: 24px !important; }
      .email-title { font-size: 32px !important; line-height: 38px !important; }
      .email-button { display: block !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;width:100%;background-color:#F3EEEB;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;word-spacing:normal;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;font-family:${EMAIL_FONT_STACK};color:#F3EEEB;">Your sign-in link for Loob. It works once and expires in 15 minutes.</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F3EEEB" style="width:100%;background-color:#F3EEEB;border-collapse:collapse;">
    <tr>
      <td align="center" class="email-outer" style="padding:40px 16px;font-family:${EMAIL_FONT_STACK};">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="email-card" bgcolor="#111111" style="width:100%;max-width:600px;background-color:#111111;border:1px solid #262626;border-radius:24px;border-collapse:separate;overflow:hidden;">

          <tr>
            <td height="6" bgcolor="#FF93A4" style="height:6px;line-height:6px;font-size:6px;background-color:#FF93A4;">&nbsp;</td>
          </tr>

          <tr>
            <td class="email-pad" style="padding:34px 40px 0 40px;font-family:${EMAIL_FONT_STACK};">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="52" valign="middle" style="width:52px;">
                    <img src="${safeLogoUrl}" width="52" height="52" alt="Loob" style="display:block;width:52px;height:52px;border:0;border-radius:14px;background-color:#FFFFFF;">
                  </td>
                  <td valign="middle" style="padding-left:14px;font-family:${EMAIL_FONT_STACK};">
                    <span style="display:block;font-size:25px;line-height:27px;font-weight:800;letter-spacing:-0.4px;color:#FFFFFF;">Loob</span>
                    <span style="display:block;margin-top:4px;font-size:10px;line-height:14px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#A1A1AA;">Reducing friction</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td class="email-pad" style="padding:36px 40px 0 40px;font-family:${EMAIL_FONT_STACK};">
              <p style="margin:0 0 12px;mso-line-height-rule:exactly;font-size:11px;line-height:16px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#FFB3BF;">Sign-in link</p>
              <h1 class="email-title" style="margin:0 0 16px;mso-line-height-rule:exactly;font-family:${EMAIL_FONT_STACK};font-size:36px;line-height:42px;font-weight:800;letter-spacing:-0.8px;color:#FFFFFF;">Come on in.</h1>
              <p style="margin:0;mso-line-height-rule:exactly;font-size:17px;line-height:27px;color:#D4D4D8;">Hi ${safeUsername}, use the button below to sign in to Loob. No password needed. If you're new here, the same link creates your account.</p>
            </td>
          </tr>

          <tr>
            <td class="email-pad" style="padding:28px 40px 0 40px;font-family:${EMAIL_FONT_STACK};">
              <a href="${safeSignInUrl}" class="email-button" style="display:inline-block;mso-padding-alt:15px 28px;padding:15px 28px;background-color:#FF93A4;border-radius:999px;font-family:${EMAIL_FONT_STACK};font-size:16px;line-height:20px;font-weight:800;color:#141414;text-decoration:none;text-align:center;">Sign in to Loob</a>
              <p style="margin:14px 0 0;mso-line-height-rule:exactly;font-size:13px;line-height:20px;color:#A1A1AA;">This link works once and expires in 15 minutes.</p>
              ${codeHtml}
            </td>
          </tr>

          <tr>
            <td class="email-pad" style="padding:26px 40px 0 40px;font-family:${EMAIL_FONT_STACK};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#191919" style="width:100%;background-color:#191919;border:1px solid #2A2A2A;border-radius:12px;border-collapse:separate;">
                <tr>
                  <td style="padding:16px 18px;font-family:${EMAIL_FONT_STACK};">
                    <p style="margin:0 0 6px;mso-line-height-rule:exactly;font-size:11px;line-height:16px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#A1A1AA;">Button not working?</p>
                    <p style="margin:0 0 8px;mso-line-height-rule:exactly;font-size:13px;line-height:20px;color:#D4D4D8;">Copy and paste this link into your browser:</p>
                    <p style="margin:0;mso-line-height-rule:exactly;font-family:${EMAIL_MONO_STACK};font-size:12px;line-height:19px;color:#FFC2CC;word-break:break-all;overflow-wrap:anywhere;">${safeSignInUrl}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td class="email-pad" style="padding:28px 40px 36px 40px;font-family:${EMAIL_FONT_STACK};">
              <div style="border-top:1px solid #252525;padding-top:24px;">
                <p style="margin:0;mso-line-height-rule:exactly;font-size:14px;line-height:23px;color:#A1A1AA;">Didn't request this email? You can safely ignore it. Nothing on your account will change.</p>
              </div>
            </td>
          </tr>

        </table>

        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
          <tr>
            <td align="center" style="padding:22px 16px 0 16px;font-family:${EMAIL_FONT_STACK};">
              <p style="margin:0;mso-line-height-rule:exactly;font-size:12px;line-height:18px;font-weight:700;color:#6B625D;">Loob: reducing friction.</p>
              <p style="margin:4px 0 0;mso-line-height-rule:exactly;font-size:11px;line-height:17px;color:#5F5651;">You received this email because a sign-in link was requested for this address.</p>
              <p style="margin:10px 0 0;mso-line-height-rule:exactly;font-size:11px;line-height:17px;"><a href="${safeOrigin}" style="color:#6B625D;text-decoration:underline;">Open Loob</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

export const magicLinkEmailText = (username: string, signInUrl: string, signInCode?: string) =>
  [
    `Hi ${cleanEmailName(username)},`,
    '',
    "Use this link to sign in to Loob. No password needed. If you're new here, the same link creates your account.",
    '',
    signInUrl,
    ...(signInCode
      ? [
          '',
          `Or open Loob in the browser you use and enter this code on the sign-in screen: ${signInCode}`,
        ]
      : []),
    '',
    'This link works once and expires in 15 minutes. The code expires with it.',
    '',
    "Didn't request this email? You can safely ignore it. Nothing on your account will change.",
    '',
    'Loob: reducing friction.',
  ].join('\n');

// Email sending function
export const sendEmail = async ({
  to,
  subject,
  html,
  text,
  from = process.env.EMAIL_FROM || 'Loob <no-reply@loob.space>'
}: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
}) => {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const gmail = getGmailConfig();
  if (gmail) {
    try {
      return await sendViaGmail({ to, subject, html, text, from: gmail.from });
    } catch (error) {
      console.error('Gmail sending failed, falling back to Resend:', error);
      if (!hasResend) throw error;
    }
  }

  if (!hasResend) {
    throw new Error('Email is not configured: set LOOB_GMAIL_* or RESEND_API_KEY in the environment.');
  }
  try {
    return await sendViaResend({ to, subject, html, text, from });
  } catch (error) {
    console.error('Email sending error:', error);
    throw error;
  }
};

export default {
  sendEmail,
};