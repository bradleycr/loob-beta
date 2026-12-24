import { NextRequest } from 'next/server';
import { POST as login } from '../auth/login/route';
import { POST as signup } from '../signup/route';
import { POST as forgotPassword } from '../auth/forgot-password/route';
import { POST as resetPassword } from '../auth/reset-password/route';
import { GET as getSession } from '../auth/session/route';

describe('passwordless auth contract', () => {
  it('refuses password-style login and points at the magic-link endpoint', async () => {
    const res = await login(
      new NextRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'ada@example.com', password: 'anything' }),
      }),
    );
    expect(res.status).toBe(410);
    expect(await res.json()).toMatchObject({ code: 'magic_link_required' });
  });

  it('refuses anonymous guest sessions while guest access is off', async () => {
    const res = await login(
      new NextRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ isAnonymous: true }),
      }),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'guest_disabled' });
  });

  it('retires signup, forgot-password, and reset-password endpoints', async () => {
    for (const handler of [signup, forgotPassword, resetPassword]) {
      const res = await handler();
      expect(res.status).toBe(410);
      expect(await res.json()).toMatchObject({ code: 'magic_link_only' });
    }
  });

  it('returns a signed-out session payload when no session cookie exists', async () => {
    const res = await getSession(new NextRequest('http://localhost/api/auth/session'));
    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload.user).toBeNull();
    expect(payload).toHaveProperty('signing');
  });
});
