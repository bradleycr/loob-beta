// app/api/map/unlocks/route.ts
//
// Loobricate "unlocked" state — a game layer on the Map, not a permission.
// Unlocking a landmark never joins a Loobricate and never changes its join
// policy. Guests keep unlocks in localStorage; signed-in accounts sync here.

import { NextRequest, NextResponse } from 'next/server';
import { getSessionCookie } from '@/lib/auth';
import { getCollection } from '@/lib/astradb';

const MAX_UNLOCKS = 500;

async function getUsers() {
  return getCollection('usersandloobricates');
}

function sanitizeIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const id = value.trim();
    if (!id || id.length > 120) continue;
    if (!out.includes(id)) out.push(id);
    if (out.length >= MAX_UNLOCKS) break;
  }
  return out;
}

export const dynamic = 'force-dynamic';

/** GET /api/map/unlocks — the signed-in account's unlocked Loobricate ids. */
export async function GET() {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json({ unlocked: [] }, { status: 200 });
    }
    const users = await getUsers();
    const user = await users.findOne({ _id: session.userId, dataType: 'userAccount' });
    return NextResponse.json({ unlocked: sanitizeIds(user?.unlockedLoobricates) }, { status: 200 });
  } catch (error) {
    console.error('Error in GET /api/map/unlocks:', error);
    return NextResponse.json({ unlocked: [] }, { status: 200 });
  }
}

/** POST /api/map/unlocks — add one unlocked Loobricate id to the account. */
export async function POST(request: NextRequest) {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }
    const body = await request.json().catch(() => null);
    const added = sanitizeIds([body?.loobricateId]);
    if (added.length === 0) {
      return NextResponse.json({ error: 'loobricateId is required' }, { status: 400 });
    }
    const users = await getUsers();
    const user = await users.findOne({ _id: session.userId, dataType: 'userAccount' });
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    const current = sanitizeIds(user.unlockedLoobricates);
    const next = sanitizeIds([...current, ...added]);
    if (next.length !== current.length) {
      await users.updateOne(
        { _id: session.userId, dataType: 'userAccount' },
        { $set: { unlockedLoobricates: next, updatedAt: new Date().toISOString() } }
      );
    }
    return NextResponse.json({ unlocked: next }, { status: 200 });
  } catch (error) {
    console.error('Error in POST /api/map/unlocks:', error);
    return NextResponse.json({ error: 'Failed to save unlock' }, { status: 500 });
  }
}
