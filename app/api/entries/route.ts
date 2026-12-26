import { NextResponse, NextRequest } from 'next/server';
import { getLibraryCollection, getSessionCookie } from '@/lib/auth';
import { canViewLoobricate } from '@/lib/loobrary/publicView';
import * as astraDb from '../../../lib/astradb';
import * as loobrary from '../../../lib/loobrary/engine';
import { runWithBlobGraph } from '../../../lib/loobrary/blob-store';
import type { ResourceKind } from '../../../lib/loobrary/types';
import { resolveResourcePhotos } from '../../../lib/generatedImages';

function toResourceKind(offeringType: unknown): ResourceKind {
  const t = typeof offeringType === 'string' ? offeringType.toLowerCase() : '';
  if (t === 'gear' || t === 'item' || t === 'tool' || t === 'tools') return 'item';
  if (t === 'venue' || t === 'location' || t === 'place' || t === 'space') return 'space';
  if (t === 'talent' || t === 'skill') return 'skill';
  if (t === 'service') return 'skill';
  return 'item';
}

/**
 * The Add tab used to write entries to their own collection, so they never
 * showed up on the Loobrary page (which reads the resource graph). Mirror each
 * new entry into the graph so it becomes a real, borrowable resource.
 */
async function mirrorEntryToLoobrary(entry: any): Promise<string | undefined> {
  if (!entry.createdBy) return undefined;
  try {
    const ownerId = String(entry.createdBy);
    let agent = loobrary.findAgentByOwner(ownerId);
    if (!agent) {
      agent = loobrary.registerAgent({
        ownerId,
        name: String(entry.creatorPseudonym || 'Loob member'),
      });
    }

    let communityId: string | undefined;
    if (entry.loobricateId) {
      const loobricateId = String(entry.loobricateId);
      let community = loobrary.listCommunities().find((c) => c.loobricateId === loobricateId);
      if (!community) {
        await loobrary.syncLoobricates();
        community = loobrary.listCommunities().find((c) => c.loobricateId === loobricateId);
      }
      communityId = community?.id;
    }

    const location =
      entry.location || entry.latitude != null || entry.longitude != null
        ? {
            label: typeof entry.location === 'string' ? entry.location : undefined,
            lat: typeof entry.latitude === 'number' ? entry.latitude : undefined,
            lng: typeof entry.longitude === 'number' ? entry.longitude : undefined,
          }
        : undefined;

    const resource = loobrary.offerResource({
      agentId: agent.id,
      kind: toResourceKind(entry.offeringType),
      title: String(entry.title || 'Untitled resource'),
      description: String(entry.description || ''),
      tags: Array.isArray(entry.tags) ? entry.tags.map(String) : [],
      communityId,
      location,
      availability:
        entry.availability === 'unavailable' || entry.status === 'unavailable'
          ? 'unavailable'
          : entry.availability === 'on_request' || entry.status === 'on_request'
            ? 'on_request'
            : 'available',
      lendingTerms:
        entry.lendingTerms && typeof entry.lendingTerms === 'object'
          ? {
              free: entry.lendingTerms.free !== false,
              deposit: typeof entry.lendingTerms.deposit === 'number' ? entry.lendingTerms.deposit : undefined,
              notes:
                typeof entry.lendingTerms.notes === 'string' && entry.lendingTerms.notes.trim()
                  ? entry.lendingTerms.notes.trim()
                  : undefined,
            }
          : typeof entry.freeToBorrow === 'boolean' || entry.lendingNotes
            ? {
                free: entry.freeToBorrow !== false,
                notes:
                  typeof entry.lendingNotes === 'string' && entry.lendingNotes.trim()
                    ? entry.lendingNotes.trim()
                    : undefined,
              }
            : undefined,
      photos: Array.isArray(entry.photos) ? entry.photos.map(String) : undefined,
    });
    return resource.id;
  } catch (error) {
    // Never lose a write that already succeeded in the legacy collection.
    console.error('Error mirroring entry to Loobrary graph:', error);
    return undefined;
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: 'Authentication required', code: 'not_authenticated' },
        { status: 401 }
      );
    }

    const data = await request.json();
    
    // Validate required fields
    if (!data.title || !data.description || !data.offeringType) {
      return NextResponse.json(
        { error: 'Required fields missing' },
        { status: 400 }
      );
    }

    if (data.photos !== undefined && !Array.isArray(data.photos)) {
      return NextResponse.json(
        { error: 'photos must be an array of image URLs' },
        { status: 400 }
      );
    }
    if (Array.isArray(data.photos) && data.photos.length > 5) {
      return NextResponse.json(
        { error: 'Maximum 5 images allowed' },
        { status: 400 }
      );
    }

    // Adding a resource to a place: the server — not the form's picker —
    // decides whether this person may add there. Any signed-in person may add
    // to an open place; an invite-only place needs the viewer to be one of its
    // members or admins (the same rule the members route and joinLoobricate use).
    if (typeof data.loobricateId === 'string' && data.loobricateId.trim()) {
      const targetId = data.loobricateId.trim();
      const library = await getLibraryCollection();
      const place = await library.findOne({ _id: targetId, dataType: 'loobricate' });
      if (!place) {
        return NextResponse.json(
          { error: 'That place does not exist', code: 'loobricate_not_found' },
          { status: 404 }
        );
      }
      if (!canViewLoobricate(place, { userId: session.userId })) {
        return NextResponse.json(
          {
            error: 'This Loobricate is invite only. Ask an admin to add you.',
            code: 'invite_only',
          },
          { status: 403 }
        );
      }
    }

    // Every Loobrary item carries 1–5 images. Uploaded URLs win; if none were
    // uploaded (or only invalid/blob URLs arrived), generate a Loob cover.
    const photos = await resolveResourcePhotos(data.photos, {
      title: String(data.title || 'Loobrary resource'),
      kind: toResourceKind(data.offeringType),
      tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
      seed: String(data.loobricateId || '') + ':' + String(data.title || ''),
    });
    
    // Get the entries collection
    const entriesCollection = await astraDb.getCollection('entries');
    
    // Never trust identity fields from the client: the signed-in account owns the entry.
    const {
      _id: _ignoredId,
      createdBy: _ignoredCreatedBy,
      creatorPseudonym: _ignoredCreatorPseudonym,
      dataType: _ignoredDataType,
      createdAt: _ignoredCreatedAt,
      updatedAt: _ignoredUpdatedAt,
      ...safeData
    } = data;

    // Create the entry
    const now = new Date().toISOString();
    const entry = {
      ...safeData,
      photos,
      createdBy: session.userId,
      creatorPseudonym: session.pseudonym,
      dataType: 'userEntry',
      createdAt: now,
      updatedAt: now,
    };
    
    // Insert the entry into the database
    const result = await entriesCollection.insertOne(entry);

    // Make it a real resource in the Loobrary graph so it shows up there.
    // A graph-storage hiccup must not turn an already-saved entry into an error.
    let loobraryResourceId: string | undefined;
    try {
      loobraryResourceId = await runWithBlobGraph(() => mirrorEntryToLoobrary(entry));
    } catch (error) {
      console.error('Error mirroring entry to Loobrary graph:', error);
    }

    return NextResponse.json({
      _id: result.insertedId,
      loobraryResourceId,
      message: 'Entry created successfully',
      ...entry
    }, { status: 201 });
  } catch (error) {
    console.error('Error creating entry:', error);
    return NextResponse.json(
      { error: 'Failed to create entry', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl?.searchParams;
    
    if (!searchParams) {
      throw new Error('Invalid request URL');
    }
    
    const offeringType = searchParams.get('offeringType');
    const userId = searchParams.get('userId');
    const loobricateId = searchParams.get('loobricateId');
    const tags = searchParams.get('tags');
    const search = searchParams.get('search');
    
    // Build filter object
    const filter: Record<string, any> = {
      dataType: 'userEntry'
    };
    
    if (offeringType) {
      filter.offeringType = offeringType;
    }
    
    if (userId) {
      filter.createdBy = userId;
    }
    
    if (loobricateId) {
      filter.loobricateId = loobricateId;
    }
    
    if (tags) {
      filter.tags = { $in: tags.split(',') };
    }
    
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Get the entries collection
    const entriesCollection = await astraDb.getCollection('entries');
    
    // Find entries matching the filter
    const entries = await entriesCollection.find(filter).toArray();
    
    return NextResponse.json(entries);
  } catch (error) {
    console.error('Error fetching entries:', error);
    return NextResponse.json(
      { error: 'Failed to fetch entries' },
      { status: 500 }
    );
  }
} 