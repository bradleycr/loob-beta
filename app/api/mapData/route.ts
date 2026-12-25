// app/api/mapData/route.ts
//
// Map feed. Works signed out, so it returns ONLY the public fields the Map
// ("Look around") draws for Loobricates: id, name, type, short description,
// image, location and join policy. Never emails, admins, members or private
// entries. A Loobricate with no saved location is simply not on the map — we
// never invent a point for it.
//
// Invite-only places are only sent to their admins and members, decided by the
// verified session account id. Everyone else's map simply does not include them.

import { NextResponse } from 'next/server';
import { getCollection } from '@/lib/astradb';
import { getSessionCookie } from '@/lib/auth';
import { toMapLoobricate, type MapLoobricate } from '@/lib/map/loobricates';
import { ensureCuratedPlacesOnce } from '@/lib/loobrary/curatedPlaces';
import { canViewLoobricate, type LoobricateViewer } from '@/lib/loobrary/publicView';

async function currentViewer(): Promise<LoobricateViewer | null> {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) return null;
    return { userId: session.userId };
  } catch {
    return null;
  }
}

const LOOBRICATE_QUERY = {
  $and: [
    {
      $or: [{ dataType: 'loobricate' }, { type: 'Loobricate' }, { isLoobricate: true }],
    },
    { name: { $exists: true, $ne: '' } },
  ],
};

export const dynamic = 'force-dynamic';

export async function GET(_request: Request) {
  try {
    // Curated places ship through code; the first public map read inserts any
    // that were never handled (insert-only, fixed ids). Never blocks the map.
    try {
      await ensureCuratedPlacesOnce();
    } catch (seedError) {
      console.warn('[mapData] curated places step failed:', seedError);
    }
    const collection = await getCollection('usersandloobricates');
    const docs = await collection.find(LOOBRICATE_QUERY).toArray();
    const viewer = await currentViewer();
    const loobricates: MapLoobricate[] = [];
    for (const doc of docs) {
      if (!canViewLoobricate(doc, viewer)) continue;
      const projected = toMapLoobricate(doc, process.env.NEXT_PUBLIC_SUPABASE_URL);
      if (projected) loobricates.push(projected);
    }
    return NextResponse.json(
      { loobricates },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Error in GET /api/mapData:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}
