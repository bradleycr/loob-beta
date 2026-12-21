import { useCallback, useMemo, useState } from 'react';

type KnowledgeGraphError = { message: string } | null;

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  const text = await res.text().catch(() => '');
  return text || `${fallback} (${res.status})`;
}

/**
 * Lightweight client hook that talks to our server-side Smithery proxy routes.
 *
 * This keeps the UI working even when the Smithery backend changes, and avoids
 * bundling any Smithery SDK code into the client.
 */
export function useKnowledgeGraph(userId: string = '') {
  const [error, setError] = useState<KnowledgeGraphError>(null);

  const getMemoryConnections = useCallback(
    async (memoryId: string) => {
      setError(null);

      const url = new URL('/api/smithery/connections', window.location.origin);
      url.searchParams.set('memoryId', memoryId);
      url.searchParams.set('userId', userId);

      const res = await fetch(url.toString());
      if (!res.ok) {
        const message = await parseErrorMessage(res, 'Failed to fetch memory connections');
        setError({ message });
        throw new Error(message);
      }

      return res.json();
    },
    [userId],
  );

  const addMemory = useCallback(
    async (content: string, source: string, metadata?: Record<string, unknown>) => {
      if (!userId) return null;
      setError(null);

      const res = await fetch('/api/smithery/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, content, source, metadata }),
      });
      if (!res.ok) {
        const message = await parseErrorMessage(res, 'Failed to add memory');
        setError({ message });
        throw new Error(message);
      }

      return res.json();
    },
    [userId],
  );

  const queryMemories = useCallback(
    async (query: string, limit: number = 5) => {
      if (!userId) return [];
      setError(null);

      const res = await fetch('/api/smithery/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, query, limit }),
      });
      if (!res.ok) {
        const message = await parseErrorMessage(res, 'Failed to query memories');
        setError({ message });
        throw new Error(message);
      }

      const data = await res.json();
      if (Array.isArray(data)) return data;
      return data?.memories || data?.results || [];
    },
    [userId],
  );

  const getInsights = useCallback(
    async (context: string) => {
      if (!userId) return [];
      setError(null);

      const res = await fetch('/api/smithery/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, context }),
      });
      if (!res.ok) {
        const message = await parseErrorMessage(res, 'Failed to generate insights');
        setError({ message });
        throw new Error(message);
      }

      const data = await res.json();
      if (Array.isArray(data)) return data;
      return data?.insights || [];
    },
    [userId],
  );

  return useMemo(
    () => ({
      isReady: Boolean(userId),
      error,
      getMemoryConnections,
      addMemory,
      queryMemories,
      getInsights,
    }),
    [userId, error, getMemoryConnections, addMemory, queryMemories, getInsights],
  );
}
