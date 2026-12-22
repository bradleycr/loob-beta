import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '../../../../lib/astradb';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'of', 'to', 'in', 'on', 'for', 'with',
  'is', 'are', 'was', 'were', 'be', 'been', 'am', 'do', 'does', 'did', 'have', 'has', 'had',
  'i', 'me', 'my', 'you', 'your', 'we', 'our', 'they', 'their', 'it', 'this', 'that', 'these',
  'those', 'what', 'which', 'who', 'how', 'when', 'where', 'why', 'can', 'could', 'should',
  'would', 'will', 'about', 'from', 'at', 'by', 'as', 'not', 'no', 'so', 'just', 'please',
]);

function tokens(text: string): Set<string> {
  const raw = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 4 && !STOPWORDS.has(t));
  return new Set(raw);
}

/**
 * Local "memory connections" graph: the selected memory plus every other
 * memory of the same user that shares meaningful keywords with it. Replaces
 * the retired external Smithery graph service.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const memoryId = searchParams.get('memoryId');
    const userId = searchParams.get('userId');

    if (!memoryId || !userId) {
      return NextResponse.json(
        { error: 'Missing required query parameters: memoryId or userId' },
        { status: 400 },
      );
    }

    const messages = await astraDb.collection('messages');
    const docs: any[] = (await messages
      .find(
        { $or: [{ userId }, { sessionId: userId, userId: { $exists: false } }] },
        { limit: 200 },
      )
      .toArray()) || [];

    const focus = docs.find((d) => (d._id || d.id) === memoryId);
    if (!focus) {
      return NextResponse.json({ nodes: [], links: [] });
    }

    const focusTokens = tokens(focus.content);
    const focusId = focus._id || focus.id || memoryId;

    const nodes: any[] = [
      { id: focusId, content: focus.content, type: 'memory', val: 8, createdAt: focus.createdAt },
    ];
    const links: any[] = [];

    for (const doc of docs) {
      const id = doc._id || doc.id;
      if (!id || id === focusId) continue;
      if (typeof doc.content !== 'string' || !doc.content.trim()) continue;

      const shared: string[] = [];
      const otherTokens = tokens(doc.content);
      for (const t of focusTokens) if (otherTokens.has(t)) shared.push(t);
      if (shared.length === 0) continue;

      nodes.push({ id, content: doc.content, type: 'memory', val: 4, createdAt: doc.createdAt });
      links.push({
        source: focusId,
        target: id,
        weight: shared.length,
        label: `shared: ${shared.slice(0, 4).join(', ')}`,
      });
    }

    return NextResponse.json({ nodes, links });
  } catch (error: any) {
    console.error('Memory connections error:', error);
    return NextResponse.json(
      { error: 'Failed to load memory connections', message: error?.message },
      { status: 500 },
    );
  }
}
