import { NextResponse } from 'next/server';
import { ingestMemories } from '../../../../lib/memoryStore';
import { astraDb } from '../../../../lib/astradb';
import {
  authenticateMemoryRequest,
  canAccessMemoryUser,
} from '../../../../lib/memoryAuth';

interface IngestBody {
  userId?: string;
  email?: string;
  username?: string;
  content?: string;
  text?: string;
  memories?: Array<Record<string, any>>;
  source?: string;
  pseudonym?: string;
}

async function resolveUserId(body: IngestBody): Promise<string> {
  const direct = typeof body.userId === 'string' ? body.userId.trim() : '';
  if (direct) return direct;

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  if (!email && !username) return '';

  try {
    const users = await astraDb.collection('usersandloobricates');
    if (email) {
      const byEmail = await users.findOne({ email, dataType: 'userAccount' });
      if (byEmail?._id) return String(byEmail._id);
    }
    if (username) {
      const byPseudonym = await users.findOne({ pseudonym: username, dataType: 'userAccount' });
      if (byPseudonym?._id) return String(byPseudonym._id);
      const byId = await users.findOne({ _id: username, dataType: 'userAccount' });
      if (byId?._id) return String(byId._id);
    }
  } catch {
    /* fall through to validation error */
  }
  return '';
}

/**
 * Headless memory ingest for other agents/tools.
 *
 * POST { userId (or email/username), source?, memories: [{ content, createdAt?, tags?, metadata? }] }
 * also accepts { content: "..." } for one note. Writes normal Memory Bank docs
 * (type "memory", metadata.source "loob", origin "external") and dedupes.
 */
export async function POST(request: Request) {
  try {
    const auth = await authenticateMemoryRequest(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = (await request.json().catch(() => ({}))) as IngestBody;
    let userId = await resolveUserId(body);
    if (!userId && !body.email && !body.username && auth.actorId) {
      userId = auth.actorId;
    }
    if (!userId) {
      return NextResponse.json(
        { error: 'Missing required field: userId (or email/username)' },
        { status: 400 }
      );
    }
    if (!canAccessMemoryUser(auth, userId)) {
      return NextResponse.json(
        { error: 'This token can only write memories for its own account' },
        { status: 403 }
      );
    }

    const memories: Array<Record<string, any>> = Array.isArray(body.memories)
      ? body.memories
      : typeof body.content === 'string' || typeof body.text === 'string'
        ? [{ content: body.content ?? body.text }]
        : [];

    if (!memories.length) {
      return NextResponse.json(
        { error: 'Missing required field: memories (array) or content' },
        { status: 400 }
      );
    }
    if (memories.length > 100) {
      return NextResponse.json(
        { error: 'Too many memories; send at most 100 per call' },
        { status: 413 }
      );
    }

    const result = await ingestMemories({
      userId,
      memories,
      source: body.source,
      pseudonym: body.pseudonym,
    });

    return NextResponse.json({
      success: true,
      userId,
      saved: result.saved,
      duplicates: result.duplicates,
      ids: result.ids,
      duplicateIds: result.duplicateIds,
    });
  } catch (error: any) {
    console.error('Error ingesting memories:', error);
    return NextResponse.json(
      { error: 'Failed to ingest memories', message: error?.message || String(error) },
      { status: 500 }
    );
  }
}
