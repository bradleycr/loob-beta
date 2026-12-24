import { NextRequest, NextResponse } from 'next/server';
import { getSessionCookie } from '@/lib/auth';
import { getDb } from '../../../lib/db/index';
import { createLoobricate, ensureLoobricateRowImage } from '../../../lib/loobrary/loobricates';
import { runWithBlobGraph } from '../../../lib/loobrary/blob-store';

// Initialize AstraDB
const astraDb = getDb();

export async function GET() {
  try {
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
    const transformedLoobricates = withImages.map(l => ({
      id: l._id,
      name: l.name || 'Unnamed Loobricate',
      description: l.description || '',
      address: l.addressLine1 ? `${l.addressLine1}, ${l.city || 'Berlin'}` : '',
      adminUsername: l.adminUsername || '',
      tags: l.tags || [],
      type: l.type || 'community',
      joinPolicy: l.joinPolicy === 'invite' ? 'invite' : 'open',
      members: l.members || [],
      admins: l.admins || [],
      email: l.email,
      location: l.location,
      dataType: 'loobricate',
      profilePhoto: l.profilePhoto,
      profilePhotoPath: l.profilePhotoPath,
      coverPhoto: l.coverPhoto,
      coverPhotoPath: l.coverPhotoPath,
      isLoobricate: true
    }));
    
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