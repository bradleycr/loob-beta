import {
  formatOwnerContextForPrompt,
  memoryQueryForResource,
  rankMemoriesForPrompt,
  type AgentOwnerContext,
} from '../companionMemory';
import { getCompanionById } from '../../companions';
import type { Agent } from '../types';

describe('companion memory grounding', () => {
  it('ranks keyword-relevant memories first and de-dupes content', () => {
    const docs = [
      { _id: 'a', content: 'Owns a cordless drill and a ladder', createdAt: '2026-12-01T10:00:00Z' },
      { _id: 'b', content: 'Prefers to lend tools on Sunday afternoons', createdAt: '2026-12-10T10:00:00Z' },
      { _id: 'c', content: 'Prefers to lend tools on Sunday afternoons', createdAt: '2026-12-11T10:00:00Z' },
      { _id: 'd', content: 'Grew up in Hamburg', createdAt: '2026-12-12T10:00:00Z' },
    ];
    const picked = rankMemoriesForPrompt(docs, 'needs a cordless drill for tools', 2);
    expect(picked.map((m) => m.id)).toEqual(['a', 'c']);
  });

  it('falls back to the newest notes when the query is unrelated', () => {
    const docs = [
      { _id: 'old', content: 'Older note about bicycles', createdAt: '2026-11-01T10:00:00Z' },
      { _id: 'new', content: 'Newer note about the community kitchen', createdAt: '2026-12-20T10:00:00Z' },
    ];
    const picked = rankMemoriesForPrompt(docs, 'quantum computing', 2);
    expect(picked.map((m) => m.id)).toEqual(['new', 'old']);
  });

  it('ignores assistant chat turns', () => {
    const docs = [
      { _id: 'assistant', role: 'assistant', content: 'How can I help with your drill?' },
      { _id: 'chat', type: 'chat', content: 'hello drill' },
      { _id: 'mem', content: 'Borrowed a drill from Bram in November' },
    ];
    expect(rankMemoriesForPrompt(docs, 'drill', 4).map((m) => m.id)).toEqual(['mem']);
  });

  it('formats the companion knowledge block for the negotiation prompt', () => {
    const agent: Agent = {
      id: 'agt_1',
      kind: 'person',
      ownerId: 'owner-1',
      name: 'Lena',
      description: 'Product designer in Kreuzberg',
      createdAt: '2026-12-01T00:00:00Z',
    };
    const companion = getCompanionById('logis')!;
    const ctx: AgentOwnerContext = {
      companion,
      companionId: companion.id,
      memories: [{ id: 'm1', content: 'Borrowed a drill in November and returned it early' }],
      ownerDescription: 'Runs a small design studio',
    };
    const prompt = formatOwnerContextForPrompt(agent, ctx);
    expect(prompt).toContain('Product designer in Kreuzberg');
    expect(prompt).toContain('Runs a small design studio');
    expect(prompt).toContain('Borrowed a drill in November');
  });

  it('clamps memory limits and builds a resource query', () => {
    const docs = Array.from({ length: 12 }, (_, index) => ({
      _id: `m${index}`,
      content: `drill note ${index}`,
      createdAt: `2026-12-${String(index + 1).padStart(2, '0')}T10:00:00Z`,
    }));
    expect(rankMemoriesForPrompt(docs, 'drill', 100)).toHaveLength(8);
    expect(
      memoryQueryForResource({
        title: 'Cordless Drill',
        description: '18V drill',
        kind: 'item',
        tags: ['tools'],
        location: { label: 'Kreuzberg' },
      })
    ).toContain('Cordless Drill');
  });
});
