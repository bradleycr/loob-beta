import {
  sendEmail,
  mailConfigured,
  mailTransport,
  magicLinkEmailTemplate,
  magicLinkEmailText,
  MAGIC_LINK_EMAIL_SUBJECT,
} from '../emailUtils';

const EMOJI_RE = /\p{Extended_Pictographic}/u;
const SIGN_IN_URL =
  'https://loob.vercel.app/api/auth/magic-link/verify?token=abc123&next=1';

const ENV_KEYS = [
  'RESEND_API_KEY',
  'EMAIL_FROM',
  'LOOB_GMAIL_CLIENT_ID',
  'LOOB_GMAIL_CLIENT_SECRET',
  'LOOB_GMAIL_REFRESH_TOKEN',
  'LOOB_GMAIL_FROM',
];

describe('emailUtils transport', () => {
  const saved: Record<string, string | undefined> = {};
  const originalFetch = global.fetch;

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('reports unconfigured when no transport is set', () => {
    expect(mailConfigured()).toBe(false);
    expect(mailTransport()).toBeNull();
  });

  it('prefers gmail when LOOB_GMAIL_* is set, else resend', () => {
    process.env.RESEND_API_KEY = 're_test';
    expect(mailTransport()).toBe('resend');
    process.env.LOOB_GMAIL_CLIENT_ID = 'id';
    process.env.LOOB_GMAIL_CLIENT_SECRET = 'secret';
    process.env.LOOB_GMAIL_REFRESH_TOKEN = 'refresh';
    expect(mailTransport()).toBe('gmail');
    expect(mailConfigured()).toBe(true);
  });

  it('sends through Resend HTTP API with bearer key and default from', async () => {
    process.env.RESEND_API_KEY = 're_test';
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: 'email_123' }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>Hi</p>' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer re_test');
    const body = JSON.parse(init.body);
    expect(body.from).toBe('Loob <no-reply@loob.space>');
    expect(body.to).toEqual(['a@example.com']);
    expect(result).toMatchObject({ success: true, provider: 'resend' });
  });

  it('retries once on a 5xx then succeeds', async () => {
    process.env.RESEND_API_KEY = 're_test';
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, text: async () => 'down' })
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => '{"id":"ok"}' });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>Hi</p>' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ success: true, provider: 'resend' });
  });

  it('does not retry a 429 quota response', async () => {
    process.env.RESEND_API_KEY = 're_test';
    const fetchMock = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      text: async () => '{"message":"quota"}',
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>Hi</p>' })
    ).rejects.toThrow(/quota/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('throws a clear error when nothing is configured', async () => {
    await expect(
      sendEmail({ to: 'a@example.com', subject: 'Hi', html: '<p>Hi</p>' })
    ).rejects.toThrow(/not configured/i);
  });

  it('forwards a plain-text alternative to Resend', async () => {
    process.env.RESEND_API_KEY = 're_test';
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: 'email_123' }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    await sendEmail({
      to: 'a@example.com',
      subject: 'Hi',
      html: '<p>Hi</p>',
      text: 'Hi',
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.html).toBe('<p>Hi</p>');
    expect(body.text).toBe('Hi');
  });

  it('builds a multipart text and HTML message for Gmail', async () => {
    process.env.LOOB_GMAIL_CLIENT_ID = 'id';
    process.env.LOOB_GMAIL_CLIENT_SECRET = 'secret';
    process.env.LOOB_GMAIL_REFRESH_TOKEN = 'refresh';
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'access-token' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ id: 'message_1' }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await sendEmail({
      to: 'a@example.com',
      subject: 'Hi',
      html: '<p>HTML hello</p>',
      text: 'Plain hello',
    });

    expect(result).toMatchObject({ success: true, provider: 'gmail' });
    const sendBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    const raw = Buffer.from(sendBody.raw, 'base64url').toString('utf8');
    expect(raw).toContain('Content-Type: multipart/alternative; boundary="');
    const boundary = raw.match(/boundary="([^"]+)"/)?.[1];
    expect(boundary).toBeTruthy();
    const parts = raw.split(`--${boundary}`);
    const decodePart = (part: string) =>
      Buffer.from(part.split(/\r\n\r\n/)[1].replace(/\s+/g, ''), 'base64').toString('utf8');
    expect(decodePart(parts[1])).toBe('Plain hello');
    expect(decodePart(parts[2])).toBe('<p>HTML hello</p>');
  });
});

describe('magic link email', () => {
  it('uses a polished, emoji-free subject with HTML and text versions', () => {
    const html = magicLinkEmailTemplate('brad', SIGN_IN_URL);
    const text = magicLinkEmailText('brad', SIGN_IN_URL);

    expect(MAGIC_LINK_EMAIL_SUBJECT).not.toMatch(EMOJI_RE);
    expect(html).not.toMatch(EMOJI_RE);
    expect(text).not.toMatch(EMOJI_RE);
    expect(MAGIC_LINK_EMAIL_SUBJECT).toContain('Loob');

    expect(html).toContain('https://loob.vercel.app/LoobLogo.png');
    expect(html).toContain('expires in 15 minutes');
    expect(html).toContain('@media only screen and (max-width: 620px)');
    expect(html).toContain(
      'href="https://loob.vercel.app/api/auth/magic-link/verify?token=abc123&amp;next=1"'
    );
    expect(text).toContain(SIGN_IN_URL);
    expect(text).toContain('expires in 15 minutes');
  });

  it('escapes the username in the HTML version', () => {
    const html = magicLinkEmailTemplate('<img src=x onerror=alert(1)>', SIGN_IN_URL);
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('strips emojis from the greeting in both versions', () => {
    const displayName = 'Brad \u2728 \u{1F680}';
    const html = magicLinkEmailTemplate(displayName, SIGN_IN_URL);
    const text = magicLinkEmailText(displayName, SIGN_IN_URL);
    expect(html).not.toMatch(EMOJI_RE);
    expect(text).not.toMatch(EMOJI_RE);
    expect(html).toContain('Hi Brad,');
    expect(text).toContain('Hi Brad,');
  });
});
