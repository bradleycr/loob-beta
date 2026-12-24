import { NextResponse } from 'next/server';
import { getSessionCookie } from '@/lib/auth';
import { getDb } from '../../../../lib/db/index';

const astraDb = getDb();

const EDITABLE_STATUSES = new Set(['available', 'unavailable', 'on_request', 'maintenance']);

function validateEntryUpdate(body: any): { updates?: Record<string, any>; error?: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Invalid request body' };
  }

  const updates: Record<string, any> = {};

  if (body.title !== undefined) {
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 120) {
      return { error: 'Title is required and must be 120 characters or fewer' };
    }
    updates.title = body.title.trim();
  }

  if (body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.length > 5000) {
      return { error: 'Description must be text up to 5000 characters' };
    }
    updates.description = body.description;
  }

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !EDITABLE_STATUSES.has(body.status)) {
      return { error: 'Invalid status' };
    }
    updates.status = body.status;
  }

  if (body.photos !== undefined) {
    if (!Array.isArray(body.photos) || body.photos.some((p: unknown) => typeof p !== 'string')) {
      return { error: 'photos must be an array of image URLs' };
    }
    if (body.photos.length > 5) {
      return { error: 'Maximum 5 images allowed' };
    }
    updates.photos = body.photos;
  }

  if (body.location !== undefined) {
    const loc = body.location;
    const validString = typeof loc === 'string' && loc.length <= 200;
    const validObject = loc !== null && typeof loc === 'object' && !Array.isArray(loc);
    if (!validString && !validObject) {
      return { error: 'Invalid location' };
    }
    updates.location = loc;
  }

  if (Object.keys(updates).length === 0) {
    return { error: 'No editable fields provided' };
  }

  return { updates };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const collection = await astraDb.collection('entries');
    const entry = await collection.findOne({ _id: id });

    if (!entry) {
      return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
    }

    return NextResponse.json(entry);
  } catch (error) {
    console.error('Error fetching entry:', error);
    return NextResponse.json(
      { error: 'Failed to fetch entry' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const collection = await astraDb.collection('entries');
    const { id } = await params;
    const body = await request.json().catch(() => null);

    // Validate the entry exists and belongs to the signed-in account.
    const existingEntry = await collection.findOne({ _id: id });
    if (!existingEntry) {
      return NextResponse.json(
        { error: 'Entry not found' },
        { status: 404 }
      );
    }
    if (String(existingEntry.createdBy) !== session.userId) {
      return NextResponse.json(
        { error: 'You can only edit your own entries' },
        { status: 403 }
      );
    }

    const { updates, error } = validateEntryUpdate(body);
    if (!updates) {
      return NextResponse.json({ error }, { status: 400 });
    }

    await collection.updateOne(
      { _id: id, createdBy: session.userId },
      { $set: { ...updates, updatedAt: new Date().toISOString() } }
    );

    // Fetch the updated entry
    const updatedEntry = await collection.findOne({ _id: id });

    return NextResponse.json(updatedEntry);
  } catch (error) {
    console.error('Error updating entry:', error);
    return NextResponse.json(
      { error: 'Failed to update entry' },
      { status: 500 }
    );
  }
} 