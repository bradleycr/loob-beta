import { NextRequest, NextResponse } from 'next/server';
import { getSessionCookie } from '@/lib/auth';
import { getDb } from '../../../lib/db/index';
import { createLoobricate, ensureLoobricateRowImage } from '../../../lib/loobrary/loobricates';
import { runWithBlobGraph } from '../../../lib/loobrary/blob-store';
import { ensureCuratedPlacesOnce } from '../../../lib/loobrary/curatedPlaces';
import {
  canViewLoobricate,
  isLoobricateAdmin,
  loobricatePrivateView,
  loobricatePublicView,
  type LoobricateViewer,
} from '../../../lib/loobrary/publicView';

// Initialize AstraDB
const astraDb = getDb();

async function currentViewer(): Promise<LoobricateViewer | null> {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous) return null;
    return { userId: session.userId };
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    // First public read after a deploy inserts the curated places (insert-only,
    // fixed ids). A failure here must never break listing existing Loobricates.
    try {
      await ensureCuratedPlacesOnce();
    } catch (seedError) {
      console.warn('[loobricates] curated places step failed:', seedError);
    }

    const collection = await astraDb.collection('usersandloobricates');
    
    // Fetch all documents that are loobricates
    const loobricates = await collection.find({
      dataType: 'loobricate'
    }).toArray();

    // Transform the data for the response; every Loobricate gets a profile image
    // (uploaded if present, otherwise generated and persisted once).
    const withImages = await Promise.all(
      loobricates.map((l) => ensureLoobricateRowImage(collection, l))
    );
    // Signed out (or signed in as someone who is not that Loobricate's admin):
    // public fields only. Private fields — email, member ids, admin ids — never
    // leave the server. Admins keep the full record they manage.
    const viewer = await currentViewer();
    const transformedLoobricates = withImages
      .filter((l) => canViewLoobricate(l, viewer))
      .map((l) =>
        isLoobricateAdmin(l, viewer) ? loobricatePrivateView(l) : loobricatePublicView(l, viewer)
      );
    
    return NextResponse.json(transformedLoobricates);
  } catch (error) {
    console.error('Error fetching loobricates:', error);
    return NextResponse.json(
      { error: 'Failed to fetch loobricates' }, 
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const body = await request.json();
    
    // Validate required fields. Description is optional for headless parity.
    if (!body.name || !String(body.name).trim()) {
      return NextResponse.json(
        { error: 'Name is required' },
        { status: 400 }
      );
    }

    // Ensure isLoobricate is always true
    // Create the app Loobricate and its Loobrary community in one step so a
    // new Loobricate is immediately visible in the Loobrary tab.
    const created = await runWithBlobGraph(() =>
      createLoobricate({
        name: body.name,
        description: body.description || '',
        ownerId: session.userId,
        creatorPseudonym: session.pseudonym,
        ownerName: session.pseudonym,
        location: body.location,
        latitude: body.latitude,
        longitude: body.longitude,
        addressLine1: body.addressLine1,
        city: body.city,
        adminUsername: body.adminUsername,
        adminPassword: body.adminPassword,
        tags: body.tags,
        profilePhoto: body.profilePhoto,
        profilePhotoPath: body.profilePhotoPath,
        type: body.type,
        joinPolicy: body.joinPolicy === 'invite' ? 'invite' : 'open',
      })
    );

    return NextResponse.json(
      {
        ...created.loobricate,
        communityId: created.community.id,
        community: created.community,
        ...(created.agent ? { agent: created.agent } : {}),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating loobricate:', error);
    return NextResponse.json(
      { error: 'Failed to create loobricate' },
      { status: 500 }
    );
  }
} 