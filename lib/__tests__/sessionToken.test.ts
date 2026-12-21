import {
  createSessionToken,
  readSessionToken,
  resetSessionTokenWarnings,
  sessionSigningStatus,
  LEGACY_UNSIGNED_CUTOFF_DEFAULT,
} from '../sessionToken';

const SECRET = 'unit-test-session-secret-0123456789abcdef';

const sample = { userId: 'u-1', pseudonym: 'Explorer', isAnonymous: false };

describe('sessionToken', () => {
  const originalSecret = process.env.SESSION_SECRET;
  const originalCutoff = process.env.SESSION_UNSIGNED_CUTOFF;
  const originalVercelEnv = process.env.VERCEL_ENV;

  beforeEach(() => {
    resetSessionTokenWarnings();
    process.env.SESSION_SECRET = SECRET;
    delete process.env.SESSION_UNSIGNED_CUTOFF;
    delete process.env.VERCEL_ENV;
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = originalSecret;
    if (originalCutoff === undefined) delete process.env.SESSION_UNSIGNED_CUTOFF;
    else process.env.SESSION_UNSIGNED_CUTOFF = originalCutoff;
    if (originalVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = originalVercelEnv;
  });

  it('signs a session and reads it back', () => {
    const token = createSessionToken(sample);
    expect(token).toContain('.');
    expect(token).not.toContain('"userId"');
    const parsed = readSessionToken(token);
    expect(parsed?.legacy).toBe(false);
    expect(parsed?.session).toEqual(sample);
  });

  it('rejects a token whose payload was rewritten', () => {
    const token = createSessionToken(sample);
    const [payload, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...sample, userId: 'victim' })).toString('base64url');
    expect(readSessionToken(`${forged}.${sig}`)).toBeNull();
    expect(payload).toBeTruthy();
  });

  it('rejects a token whose signature was tampered with', () => {
    const [payload] = createSessionToken(sample).split('.');
    const badSig = Buffer.from('x'.repeat(32)).toString('base64url');
    expect(readSessionToken(`${payload}.${badSig}`)).toBeNull();
  });

  it('rejects malformed tokens', () => {
    expect(readSessionToken('')).toBeNull();
    expect(readSessionToken(null)).toBeNull();
    expect(readSessionToken('not-a-token')).toBeNull();
    expect(readSessionToken('{broken json')).toBeNull();
  });

  it('accepts a legacy unsigned cookie before the cutoff and refuses it after', () => {
    const legacy = JSON.stringify(sample);
    const cutoff = new Date(LEGACY_UNSIGNED_CUTOFF_DEFAULT).getTime();

    const before = readSessionToken(legacy, cutoff - 1000);
    expect(before?.legacy).toBe(true);
    expect(before?.session).toEqual(sample);

    expect(readSessionToken(legacy, cutoff + 1000)).toBeNull();
  });

  it('honours SESSION_UNSIGNED_CUTOFF for the legacy window', () => {
    process.env.SESSION_UNSIGNED_CUTOFF = '2030-01-01T00:00:00Z';
    const legacy = JSON.stringify(sample);
    expect(readSessionToken(legacy, new Date('2029-12-31T00:00:00Z').getTime())?.legacy).toBe(true);
    expect(readSessionToken(legacy, new Date('2030-01-02T00:00:00Z').getTime())).toBeNull();
  });

  it('falls back to the legacy unsigned format when SESSION_SECRET is not configured', () => {
    delete process.env.SESSION_SECRET;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const token = createSessionToken(sample);
    expect(token).toBe(JSON.stringify(sample));
    expect(warn).toHaveBeenCalled();
    // Unsigned cookie is readable as legacy inside the window.
    expect(readSessionToken(token)?.legacy).toBe(true);
    // A signed token cannot be verified without the secret.
    process.env.SESSION_SECRET = SECRET;
    const signed = createSessionToken(sample);
    delete process.env.SESSION_SECRET;
    expect(readSessionToken(signed)).toBeNull();
    warn.mockRestore();
  });

  it('treats a too-short SESSION_SECRET as not configured', () => {
    process.env.SESSION_SECRET = 'short';
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(createSessionToken(sample)).toBe(JSON.stringify(sample));
    warn.mockRestore();
  });
});

describe('sessionToken production fail-closed', () => {
  const originalSecret = process.env.SESSION_SECRET;
  const originalVercelEnv = process.env.VERCEL_ENV;

  beforeEach(() => {
    resetSessionTokenWarnings();
    process.env.VERCEL_ENV = 'production';
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = originalSecret;
    if (originalVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = originalVercelEnv;
    resetSessionTokenWarnings();
  });

  it('refuses to issue an unsigned cookie in production when SESSION_SECRET is missing', () => {
    delete process.env.SESSION_SECRET;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => createSessionToken(sample)).toThrow(/SESSION_SECRET/);
    expect(sessionSigningStatus()).toMatchObject({ configured: false, mode: 'unsigned-refused' });
    warn.mockRestore();
  });

  it('refuses unsigned legacy cookies in production when SESSION_SECRET is missing', () => {
    delete process.env.SESSION_SECRET;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(readSessionToken(JSON.stringify(sample))).toBeNull();
    warn.mockRestore();
  });

  it('still accepts legacy unsigned cookies in production while the secret is set and inside the window', () => {
    process.env.SESSION_SECRET = SECRET;
    expect(sessionSigningStatus()).toMatchObject({ configured: true, mode: 'signed' });
    expect(readSessionToken(JSON.stringify(sample))?.legacy).toBe(true);
  });

  it('reports unsigned-dev-fallback outside production', () => {
    delete process.env.VERCEL_ENV;
    delete process.env.SESSION_SECRET;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(sessionSigningStatus()).toMatchObject({ configured: false, mode: 'unsigned-dev-fallback' });
    warn.mockRestore();
  });
});
