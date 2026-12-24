// Shared Memory Bank filtering and retrieval.
//
// Used by both the companion chat prompt builder and the public memory query
// endpoint so they agree on what counts as a memory (chat turns and assistant
// replies are not memories) and how notes are ranked.

export interface RankedMemoryEntry {
  id: string;
  content: string;
  createdAt?: string;
  score: number;
  time: number;
}

export interface RankMemoryOptions {
  /** Fill with the freshest notes if the query has too few matches. */
  fillRecent?: boolean;
  /** Maximum characters kept per note (default: no truncation). */
  maxContent?: number;
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'of', 'to', 'in', 'on', 'for', 'with',
  'is', 'are', 'was', 'were', 'be', 'been', 'am', 'do', 'does', 'did', 'have', 'has', 'had',
  'i', 'me', 'my', 'you', 'your', 'we', 'our', 'they', 'their', 'it', 'this', 'that', 'these',
  'those', 'what', 'which', 'who', 'how', 'when', 'where', 'why', 'can', 'could', 'should',
  'would', 'will', 'about', 'from', 'at', 'by', 'as', 'not', 'no', 'so', 'just', 'please',
]);

/** Light plural folding so "tools" and "tool" match each other. */
function stem(token: string): string {
  if (token.length > 4 && token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && (token.endsWith('ches') || token.endsWith('shes') || token.endsWith('xes'))) {
    return token.slice(0, -2);
  }
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

export function tokenize(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token))
    .map(stem);
}

function memoryTime(doc: any): number {
  const raw = doc?.createdAt || doc?.timestamp || 0;
  const time = new Date(raw).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function textOf(doc: any): string {
  return typeof doc?.content === 'string' ? doc.content.replace(/\s+/g, ' ').trim() : '';
}

/** True for Memory Bank notes only — excludes chat turns and assistant replies. */
export function isMemoryDoc(doc: any): boolean {
  if (!doc || typeof doc !== 'object') return false;
  if (doc.role === 'assistant') return false;
  if (doc.type === 'chat' || doc.type === 'message') return false;
  return textOf(doc).length > 0;
}

/**
 * Rank Memory Bank docs by keyword overlap with the query.
 * Returns only relevant notes unless `fillRecent` is enabled.
 */
export function rankMemoryDocs(
  docs: any[],
  query: string,
  limit = 5,
  options: RankMemoryOptions = {}
): RankedMemoryEntry[] {
  const max = Math.max(1, Math.min(Math.floor(Number(limit)) || 5, 200));
  const maxContent =
    typeof options.maxContent === 'number' && options.maxContent > 0
      ? Math.floor(options.maxContent)
      : Number.POSITIVE_INFINITY;

  const candidates = (Array.isArray(docs) ? docs : [])
    .filter(isMemoryDoc)
    .map((doc) => ({ doc, text: textOf(doc) }))
    .map(({ doc, text }) => ({
      id: String(doc._id || doc.id || ''),
      text,
      content: text.slice(0, maxContent),
      createdAt: doc.createdAt || doc.timestamp || undefined,
      time: memoryTime(doc),
      tokens: new Set(tokenize(text)),
    }));

  const queryTokens = tokenize(query);
  const scored = candidates
    .map((candidate) => {
      let score = 0;
      for (const token of queryTokens) {
        if (candidate.tokens.has(token)) score += 1;
      }
      return { candidate, score };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.candidate.time - a.candidate.time;
    });

  const picked: Array<{ candidate: typeof candidates[number]; score: number }> = [];
  const seen = new Set<string>();
  const add = (entry: { candidate: typeof candidates[number]; score: number }) => {
    if (picked.length >= max || seen.has(entry.candidate.content)) return;
    seen.add(entry.candidate.content);
    picked.push(entry);
  };

  for (const entry of scored) {
    if (entry.score > 0) add(entry);
  }

  if (options.fillRecent && picked.length < Math.min(2, max)) {
    const newest = candidates
      .map((candidate) => ({ candidate, score: 0 }))
      .sort((a, b) => b.candidate.time - a.candidate.time);
    for (const entry of newest) {
      if (picked.length >= Math.min(2, max)) break;
      add(entry);
    }
  }

  return picked.map(({ candidate, score }) => ({
    id: candidate.id,
    content: candidate.content,
    createdAt: candidate.createdAt,
    score,
    time: candidate.time,
  }));
}
