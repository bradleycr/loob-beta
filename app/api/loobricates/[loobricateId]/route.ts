import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../lib/db/index';
import { getSessionCookie } from '../../../../lib/auth';
import {
  canViewLoobricate,
  isLoobricateAdmin,
  isLoobricateMember,
  loobricatePrivateView,
  loobricatePublicView,
  type LoobricateViewer,
} from '../../../../lib/loobrary/publicView';
import { getLoobricate } from '../../../../lib/loobrary/loobricates';
import { runWithBlobGraph } from '../../../../lib/loobrary/blob-store';
import { LoobError } from '../../../../lib/loobrary/types';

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

async function getCollection() {
  try {
    return await astraDb.collection('usersandloobricates');
  } catch (error) {
    console.error('Error accessing collection:', error);
    throw new Error('Database connection failed');
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ loobricateId: string }> }
) {
  try {
    const { loobricateId } = await context.params;
    if (!loobricateId) {
      return NextResponse.json({ error: 'Loobricate ID is required' }, { status: 400 });
    }

    console.log('Fetching loobricate:', loobricateId);
    // Resolve the place to its graph community on the server: shared
    // resources are stored against the community id, so the place page needs
    // that id to look up what is on its shelf.
    let resolved: Awaited<ReturnType<typeof getLoobricate>>;
    try {
      resolved = await runWithBlobGraph(() => getLoobricate(loobricateId));
    } catch (error) {
      if (error instanceof LoobError && error.status === 404) {
        console.log('Loobricate not found:', loobricateId);
        return NextResponse.json({ error: 'Loobricate not found' }, { status: 404 });
      }
      throw error;
    }
    const loobricate = resolved.loobricate;
    const communityId = resolved.community?.id ?? null;

    if (!loobricate) {
      console.log('Loobricate not found:', loobricateId);
      return NextResponse.json({ error: 'Loobricate not found' }, { status: 404 });
    }

    // Invite-only places do not exist for anyone who is not their admin or
    // member (by verified account id): 404, so their name and address are not
    // revealed either.
    const viewer = await currentViewer();
    if (!canViewLoobricate(loobricate, viewer)) {
      return NextResponse.json({ error: 'Loobricate not found' }, { status: 404 });
    }

    // Signed-out visitors (and people who are neither admin nor member of this
    // place) get the public fields only: no email, member or admin ids.
    const seesPrivate =
      isLoobricateAdmin(loobricate, viewer) || isLoobricateMember(loobricate, viewer);
    const view = seesPrivate
      ? loobricatePrivateView(loobricate)
      : loobricatePublicView(loobricate, viewer);
    return NextResponse.json({ ...view, communityId });
  } catch (error) {
    console.error('Error fetching loobricate:', error);
    return NextResponse.json(
      { error: 'Failed to fetch loobricate', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ loobricateId: string }> }
) {
    const { loobricateId } = await params;
  try {
    if (!loobricateId) {
      return NextResponse.json({ error: 'Loobricate ID is required' }, { status: 400 });
    }

    const collection = await getCollection();
    const updates = await request.json();

    const existing = await collection.findOne({
      _id: loobricateId,
      dataType: 'loobricate'
    });
    if (!existing) {
      return NextResponse.json(
        { error: 'Loobricate not found' },
        { status: 404 }
      );
    }

    // Only this place's admins (verified account id) may edit it.
    const viewer = await currentViewer();
    if (!viewer?.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }
    if (!isLoobricateAdmin(existing, viewer)) {
      return NextResponse.json(
        { error: 'Only an admin of this Loobricate can edit it', code: 'not_admin' },
        { status: 403 }
      );
    }

    // Ensure we're only updating allowed fields that were actually provided.
    const allowedFields = [
      'name',
      'description',
      'addressLine1',
      'city',
      'adminUsername',
      'tags',
      'type',
      'joinPolicy',
      'profilePhoto',
      'profilePhotoPath',
      'coverPhoto',
      'coverPhotoPath',
      'location',
      'latitude',
      'longitude',
    ] as const;
    const allowedUpdates: Record<string, any> = {
      updatedAt: new Date().toISOString()
    };
    for (const field of allowedFields) {
      if (updates[field] !== undefined) allowedUpdates[field] = updates[field];
    }
    // A place on the Map needs a real, finite pair of coordinates. Anything
    // else is dropped rather than guessed, so a Loobricate without a pin simply
    // stays off the map.
    if (allowedUpdates.latitude !== undefined || allowedUpdates.longitude !== undefined) {
      const lat = typeof allowedUpdates.latitude === 'number' ? allowedUpdates.latitude : NaN;
      const lng = typeof allowedUpdates.longitude === 'number' ? allowedUpdates.longitude : NaN;
      const real =
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180 &&
        !(lat === 0 && lng === 0);
      if (real) {
        allowedUpdates.latitude = lat;
        allowedUpdates.longitude = lng;
      } else {
        delete allowedUpdates.latitude;
        delete allowedUpdates.longitude;
      }
    }
    if (allowedUpdates.location !== undefined) {
      allowedUpdates.location =
        typeof allowedUpdates.location === 'string'
          ? allowedUpdates.location.trim().slice(0, 200)
          : '';
    }

    if (
      allowedUpdates.joinPolicy !== undefined &&
      allowedUpdates.joinPolicy !== 'open' &&
      allowedUpdates.joinPolicy !== 'invite'
    ) {
      return NextResponse.json(
        { error: 'joinPolicy must be "open" or "invite"' },
        { status: 400 }
      );
    }

    // Membership is deliberately not written here: it has one writer,
    // lib/loobrary/connections.changeMembership, reachable through the
    // /members and /users/.../loobricates endpoints. Overwriting the arrays
    // from a general loobricate save could demote admins or drop mirrors.
    const result = await collection.updateOne(
      {
        _id: loobricateId,
        dataType: 'loobricate'
      },
      { $set: allowedUpdates }
    );

    if (!result.matchedCount) {
      return NextResponse.json(
        { error: 'Loobricate not found' },
        { status: 404 }
      );
    }

    // Fetch and return the updated document
    const updated = await collection.findOne({
      _id: loobricateId,
      dataType: 'loobricate'
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating loobricate:', error);
    return NextResponse.json(
      { error: 'Failed to update loobricate' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ loobricateId: string }> }
) {
    const { loobricateId } = await params;
  try {
    if (!loobricateId) {
      return NextResponse.json({ error: 'Loobricate ID is required' }, { status: 400 });
    }

    const viewer = await currentViewer();
    if (!viewer?.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const collection = await getCollection();
    const updates = await request.json();

    const existing = await collection.findOne({
      _id: loobricateId,
      dataType: 'loobricate'
    });
    if (!existing) {
      return NextResponse.json(
        { error: 'Loobricate not found' },
        { status: 404 }
      );
    }
    if (!isLoobricateAdmin(existing, viewer)) {
      return NextResponse.json(
        { error: 'Only an admin of this Loobricate can edit it', code: 'not_admin' },
        { status: 403 }
      );
    }

    // For PATCH, we only update the specific fields provided
    const allowedUpdates = {
      ...(updates.profilePhoto !== undefined && { profilePhoto: updates.profilePhoto }),
      ...(updates.profilePhotoPath !== undefined && { profilePhotoPath: updates.profilePhotoPath }),
      ...(updates.coverPhoto !== undefined && { coverPhoto: updates.coverPhoto }),
      ...(updates.coverPhotoPath !== undefined && { coverPhotoPath: updates.coverPhotoPath }),
      updatedAt: new Date().toISOString()
    };

    // Update the loobricate
    const result = await collection.updateOne(
      { 
        _id: loobricateId,
        dataType: 'loobricate'
      },
      { $set: allowedUpdates }
    );

    if (!result.matchedCount) {
      return NextResponse.json(
        { error: 'Loobricate not found' },
        { status: 404 }
      );
    }

    // Fetch and return the updated document
    const updated = await collection.findOne({
      _id: loobricateId,
      dataType: 'loobricate'
    });

    if (!updated) {
      return NextResponse.json(
        { error: 'Failed to fetch updated loobricate' },
        { status: 500 }
      );
    }

    return NextResponse.json(updated);

  } catch (error) {
    console.error('Error updating loobricate:', error);
    return NextResponse.json(
      { error: 'Failed to update loobricate' },
      { status: 500 }
    );
  }
} 