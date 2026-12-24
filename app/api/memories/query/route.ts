import { NextResponse } from 'next/server';
import { astraDb } from '../../../../lib/astradb';
import { authenticateMemoryRequest, canAccessMemoryUser } from '../../../../lib/memoryAuth';
import { rankMemoryDocs, tokenize } from '../../../../lib/memoryRetrieval';

/**
 * Memory retrieval used by chat companions and external agents.
 * Reads only the target user's Memory Bank notes (excludes chat turns) and
 * ranks them by keyword overlap.
 *
 * POST { userId?, query, limit? } — userId defaults to the token/session owner.
 */
export async function POST(request: Request) {
  try {
    const auth = await authenticateMemoryRequest(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json().catch(() => ({}));
    let userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    if (!userId && auth.actorId) userId = auth.actorId;
    const query: string = typeof body?.query === 'string' ? body.query : '';
    const rawLimit = Number.isFinite(Number(body?.limit)) ? Number(body.limit) : 5;
    const limit = Math.max(1, Math.min(rawLimit, 20));

    if (!userId) {
      return NextResponse.json({ error: 'Missing required field: userId' }, { status: 400 });
    }
    if (!canAccessMemoryUser(auth, userId)) {
      return NextResponse.json(
        { error: 'This token can only query memories for its own account' },
        { status: 403 }
      );
    }

    if (tokenize(query).length === 0) {
      return NextResponse.json({ memories: [] });
    }

    const messages = await astraDb.collection('messages');
    const dbQuery: any = {
      $or: [
        { userId },
        { sessionId: userId, userId: { $exists: false } },
      ],
    };

    const cursor = messages.find(dbQuery, { limit: 200 });
    const docs: any[] = (await cursor.toArray()) || [];

    const memories = rankMemoryDocs(docs, query, limit).map((entry) => ({
      id: entry.id,
      content: entry.content,
      timestamp: entry.createdAt || new Date(entry.time || Date.now()).toISOString(),
      score: Number(entry.score.toFixed(2)),
    }));

    return NextResponse.json({ memories });
  } catch (error: any) {
    console.error('Memory query error:', error);
    return NextResponse.json(
      { error: 'Failed to query memories', message: error?.message },
      { status: 500 },
    );
  }
}
