import { NextRequest } from 'next/server';
import { POST } from '../omi-create-memory/route';
import { createSessionToken, SESSION_COOKIE_NAME } from '../../../lib/sessionToken';

function sessionCookie(userId: string) {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const token = createSessionToken({
    userId,
    pseudonym: 'Ada',
    email: 'ada@example.com',
    isAnonymous: false,
    hasChosenCompanion: true,
    discoveredCompanions: [],
    connectedLoobricates: [],
  } as any);
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

function post(body: any, cookie?: string) {
  return POST(
    new NextRequest('http://localhost/api/omi-create-memory', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

describe('/api/omi-create-memory authentication', () => {
  it('rejects unauthenticated callers', async () => {
    const res = await post({ userId: 'user-a', content: 'Remember this' });
    expect(res.status).toBe(401);
    expect((await res.json()).success).toBe(false);
  });

  it('rejects a valid session writing to another account', async () => {
    const res = await post(
      { userId: 'user-a', content: 'Injected' },
      sessionCookie('user-b'),
    );
    expect(res.status).toBe(403);
    expect((await res.json()).success).toBe(false);
  });
});
