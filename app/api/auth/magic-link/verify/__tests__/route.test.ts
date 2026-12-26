import { createHash } from 'crypto';
import { NextRequest } from 'next/server';
import { applyUpdate, matches } from '@/lib/db/local';
import { getCollection } from '@/lib/astradb';
import { GET } from '../route';

jest.mock('@/lib/astradb', () => ({ getCollection: jest.fn() }));
jest.mock('@/lib/sessionToken', () => ({ createSessionToken: () => 'token' }));
jest.mock('@/lib/auth', () => ({
  buildUserSession: (user: any) => ({ id: user._id }),
  getRequestOrigin: () => 'https://loob.vercel.app',
  SESSION_COOKIE_NAME: 'loob_session',
  SESSION_COOKIE_OPTIONS: {},
}));

const token = 'a'.repeat(40);
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
let user: any;

beforeEach(() => {
  user = {
    _id: 'u1',
    email: 'a@example.com',
    dataType: 'userAccount',
    magicTokenHash: hash(token),
    magicTokenExpiresAt: new Date(Date.now() + 60000).toISOString(),
  };
  (getCollection as jest.Mock).mockResolvedValue({
    findOne: async (filter: any) => (matches(user, filter) ? { ...user } : null),
    updateOne: async (filter: any, update: any) => {
      if (!matches(user, filter)) return { matchedCount: 0 };
      user = applyUpdate(user, update);
      return { matchedCount: 1 };
    },
  });
});

const open = (t = token) =>
  GET(new NextRequest(`https://loob.vercel.app/api/auth/magic-link/verify?token=${t}`));

it('sends the emailed link back to the place it started from, once', async () => {
  user.magicNextPath = '/place/loob-place-futura-house';
  const res = await open();
  expect(res.headers.get('location')).toBe('https://loob.vercel.app/place/loob-place-futura-house');
  expect(user.magicNextPath).toBeUndefined();
  // the token is spent: a second open is refused
  expect((await open()).headers.get('location')).toContain('magic=invalid');
});

it('falls back to the map and never honours an outside address', async () => {
  user.magicNextPath = 'https://evil.example/steal';
  const res = await open();
  expect(res.headers.get('location')).toBe('https://loob.vercel.app/');
});

it('lands on the map when no return path was stored', async () => {
  expect((await open()).headers.get('location')).toBe('https://loob.vercel.app/');
});
