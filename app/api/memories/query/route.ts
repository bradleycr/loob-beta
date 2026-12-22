import { NextResponse } from 'next/server';
import { astraDb } from '../../../../lib/astradb';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'of', 'to', 'in', 'on', 'for', 'with',
  'is', 'are', 'was', 'were', 'be', 'been', 'am', 'do', 'does', 'did', 'have', 'has', 'had',
  'i', 'me', 'my', 'you', 'your', 'we', 'our', 'they', 'their', 'it', 'this', 'that', 'these',
  'those', 'what', 'which', 'who', 'how', 'when', 'where', 'why', 'can', 'could', 'should',
  'would', 'will', 'about', 'from', 'at', 'by', 'as', 'not', 'no', 'so', 'just', 'please',
]);

function tokenize(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

/**
 * Local memory retrieval used to give the chat companion relevant context.
 * Replaces the retired Smithery knowledge-graph proxy: reads the user's own
 * memories from the messages collection and ranks them by keyword overlap.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const userId: string = body.userId || '';
    const query: string = body.query || '';
    const rawLimit = Number.isFinite(Number(body.limit)) ? Number(body.limit) : 5;
    const limit = Math.max(1, Math.min(rawLimit, 20));

    if (!userId) {
      return NextResponse.json({ error: 'Missing required field: userId' }, { status: 400 });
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

    const queryTokens = tokenize(query);
    if (queryTokens.length === 0) {
      return NextResponse.json({ memories: [] });
    }

    const scored = docs
      .filter((doc) => typeof doc?.content === 'string' && doc.content.trim().length > 0)
      .map((doc) => {
        const contentTokens = new Set(tokenize(doc.content));
        let score = 0;
        for (const token of queryTokens) {
          if (contentTokens.has(token)) score += 1;
          else if (doc.content.toLowerCase().includes(token)) score += 0.5;
        }
        return { doc, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const ta = new Date(a.doc.createdAt || a.doc.timestamp || 0).getTime();
        const tb = new Date(b.doc.createdAt || b.doc.timestamp || 0).getTime();
        return tb - ta;
      })
      .slice(0, limit);

    const memories = scored.map(({ doc, score }) => ({
      id: doc._id || doc.id || '',
      content: doc.content,
      timestamp: doc.createdAt || doc.timestamp || new Date().toISOString(),
      score: Number(score.toFixed(2)),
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

