import { sendEmail, mailConfigured, mailTransport } from '../emailUtils';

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
});
