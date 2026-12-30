// GET /api/companion/digest
//
// "While you were away" for the signed-in person: what their companion's
// background work came to (deals ready for a yes, loans to confirm or thank,
// things found for what they asked for). Session only — the account id comes
// from the verified cookie, never from the request.

import { NextResponse } from 'next/server';
import { getSessionCookie } from '@/lib/auth';
import { runWithBlobGraph } from '@/lib/loobrary/blob-store';
import { buildAwayDigest } from '@/lib/loobrary/awayDigest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function companionIdOf(active: any): string | null {
  if (!active) return null;
  if (typeof active === 'string') return active;
  if (typeof active === 'object') {
    const id = active.id ?? active.companionId ?? active._id;
    return id ? String(id) : null;
  }
  return null;
}

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET() {
  const session = await getSessionCookie();
  if (!session || session.isAnonymous || !session.userId) {
    return NextResponse.json(
      { agent: null, companionId: null, items: [], generatedAt: new Date().toISOString(), signedIn: false },
      { status: 200, headers: NO_STORE }
    );
  }

  try {
    const digest = await runWithBlobGraph(() =>
      buildAwayDigest({
        ownerId: session.userId,
        companionId: companionIdOf(session.activeCompanion),
      })
    );
    return NextResponse.json({ ...digest, signedIn: true }, { headers: NO_STORE });
  } catch (error) {
    console.error('companion digest failed', error);
    return NextResponse.json(
      { agent: null, companionId: null, items: [], generatedAt: new Date().toISOString(), signedIn: true },
      { status: 200, headers: NO_STORE }
    );
  }
}
