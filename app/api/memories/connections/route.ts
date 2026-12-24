import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '../../../../lib/astradb';
import { authenticateMemoryRequest, canAccessMemoryUser } from '../../../../lib/memoryAuth';

const DEFAULT_USER_ID = '7d42cc8c-fc3b-4314-82cc-8cfc3b5314d9';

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

function sourceOf(doc: any): 'omi' | 'loob' {
  const raw = String(doc?.metadata?.source || doc?.type || '').toLowerCase();
  return raw === 'omi' || raw === 'omi_memory' ? 'omi' : 'loob';
}

function idOf(doc: any): string {
  return String(doc?._id || doc?.id || '');
}

function toNode(doc: any, val = 4) {
  return {
    id: idOf(doc),
    content: doc.content,
    type: 'memory',
    source: sourceOf(doc),
    val,
    createdAt: doc.createdAt || doc.timestamp || null,
  };
}

function sharedTokens(a: Set<string>, b: Set<string>): string[] {
  const shared: string[] = [];
  for (const t of a) if (b.has(t)) shared.push(t);
  return shared;
}

/**
 * Local "memory connections" graph: either the focused memory plus every other
 * memory of the same user that shares meaningful keywords with it, or (when no
 * memoryId is supplied) the whole memory graph connected by shared keywords.
 * Replaces the retired external Smithery graph service.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const memoryId = searchParams.get('memoryId');
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json(
        { error: 'Missing required query parameter: userId' },
        { status: 400 },
      );
    }

    const auth = await authenticateMemoryRequest(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!canAccessMemoryUser(auth, userId)) {
      return NextResponse.json({ error: 'You can only view your own memory graph' }, { status: 403 });
    }

    const messages = await astraDb.collection('messages');
    const rawDocs: any[] = (await messages
      .find(
        {
          $or: [
            { userId },
            { sessionId: userId, userId: { $exists: false } },
            { userId: DEFAULT_USER_ID, 'metadata.universalOmiMemory': true },
          ],
        },
        { limit: 200 },
      )
      .toArray()) || [];

    const docs = rawDocs
      .filter((doc) => idOf(doc) && typeof doc.content === 'string' && doc.content.trim())
      .sort(
        (a, b) =>
          new Date(b.createdAt || b.timestamp || 0).getTime() -
          new Date(a.createdAt || a.timestamp || 0).getTime(),
      );

    if (docs.length === 0) {
      return NextResponse.json({ nodes: [], links: [] });
    }

    // Focused view: one memory and everything connected to it.
    if (memoryId) {
      const focus = docs.find((doc) => idOf(doc) === memoryId);
      if (!focus) {
        return NextResponse.json({ nodes: [], links: [] });
      }

      const focusId = idOf(focus);
      const focusTokens = tokens(focus.content);
      const nodes: any[] = [toNode(focus, 8)];
      const links: any[] = [];

      for (const doc of docs) {
        const id = idOf(doc);
        if (id === focusId) continue;
        const shared = sharedTokens(focusTokens, tokens(doc.content));
        if (shared.length === 0) continue;

        nodes.push(toNode(doc, 4));
        links.push({
          source: focusId,
          target: id,
          weight: shared.length,
          label: `shared: ${shared.slice(0, 4).join(', ')}`,
        });
        if (nodes.length >= 60) break;
      }

      return NextResponse.json({ nodes, links });
    }

    // Whole-memory graph: every memory is a node, keyword overlap draws edges.
    const graphDocs = docs.slice(0, 80);
    const nodes = graphDocs.map((doc) => toNode(doc, 4));
    const linkMap = new Map<string, { source: string; target: string; weight: number; label: string }>();
    const tokenSets = graphDocs.map((doc) => tokens(doc.content));

    for (let i = 0; i < graphDocs.length; i += 1) {
      for (let j = i + 1; j < graphDocs.length; j += 1) {
        const shared = sharedTokens(tokenSets[i], tokenSets[j]);
        if (shared.length === 0) continue;
        const source = idOf(graphDocs[i]);
        const target = idOf(graphDocs[j]);
        const key = source < target ? `${source}:${target}` : `${target}:${source}`;
        const existing = linkMap.get(key);
        if (existing) {
          existing.weight += shared.length;
          existing.label = `shared: ${shared.slice(0, 4).join(', ')}`;
        } else {
          linkMap.set(key, {
            source,
            target,
            weight: shared.length,
            label: `shared: ${shared.slice(0, 4).join(', ')}`,
          });
        }
      }
    }

    return NextResponse.json({
      nodes,
      links: Array.from(linkMap.values()).slice(0, 240),
    });
  } catch (error: any) {
    console.error('Memory connections error:', error);
    return NextResponse.json(
      { error: 'Failed to load memory connections', message: error?.message },
      { status: 500 },
    );
  }
}
