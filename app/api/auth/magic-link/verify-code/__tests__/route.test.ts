import { createHash } from 'crypto';
import { NextRequest } from 'next/server';
import { applyUpdate, matches } from '@/lib/db/local';
import { getCollection } from '@/lib/astradb';
import { POST } from '../route';

jest.mock('@/lib/astradb', () => ({ getCollection: jest.fn() }));
jest.mock('@/lib/sessionToken', () => ({ createSessionToken: () => 'token' }));
jest.mock('@/lib/auth', () => ({
  buildUserSession: (user: any) => ({ id: user._id }),
  SESSION_COOKIE_NAME: 'loob_session',
  SESSION_COOKIE_OPTIONS: {},
}));

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
let user: any;

beforeEach(() => {
  user = {
    _id: 'u1',
    email: 'a@example.com',
    dataType: 'userAccount',
    magicCodeHash: hash('123456'),
    magicCodeExpiresAt: new Date(Date.now() + 60000).toISOString(),
    magicCodeAttempts: 0,
  };
  (getCollection as jest.Mock).mockResolvedValue({
    findOne: async () => ({ ...user }),
    updateOne: async (filter: any, update: any) => {
      if (!matches(user, filter)) return { matchedCount: 0 };
      user = applyUpdate(user, update);
      return { matchedCount: 1 };
    },
  });
});

const submit = (code: string, ip: string) =>
  POST(
    new NextRequest('http://localhost/api/auth/magic-link/verify-code', {
      method: 'POST',
      headers: { 'x-forwarded-for': ip },
      body: JSON.stringify({ email: 'a@example.com', code }),
    })
  );

it('signs in with the right code, once', async () => {
  expect((await submit('123456', '1.1.1.1')).status).toBe(200);
  expect((await submit('123456', '1.1.1.1')).status).toBe(401);
});

it('counts parallel wrong guesses against one limit of five', async () => {
  await Promise.all(Array.from({ length: 12 }, (_, i) => submit('000000', `2.2.2.${i}`)));
  expect(user.magicCodeAttempts).toBe(5);
  expect((await submit('123456', '3.3.3.3')).status).toBe(401);
});

it('returns the stored in-app place path and clears it', async () => {
  user.magicNextPath = '/place/loob-place-futura-house';
  const res = await submit('123456', '4.4.4.4');
  expect(res.status).toBe(200);
  expect((await res.json()).next).toBe('/place/loob-place-futura-house');
  expect(user.magicNextPath).toBeUndefined();
});

it('never returns an outside address stored as the return target', async () => {
  user.magicNextPath = 'https://evil.example/steal';
  const res = await submit('123456', '5.5.5.5');
  expect((await res.json()).next).toBe('/');
});
