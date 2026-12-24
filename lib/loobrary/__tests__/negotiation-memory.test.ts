import { generateNegotiationDraft } from '../negotiation';
import type { Agent, Resource } from '../types';

const mockCreate = jest.fn();

const mockUsers: Record<string, any> = {
  'owner-borrower': { _id: 'owner-borrower', dataType: 'userAccount', activeCompanion: { id: 'logis' }, description: 'Builds community infrastructure' },
  'owner-lender': { _id: 'owner-lender', dataType: 'userAccount', activeCompanion: { id: 'harmoni' } },
};

const mockMessages: Record<string, any[]> = {
  'owner-borrower': [
    { _id: 'bm1', userId: 'owner-borrower', content: 'Needs a cordless drill for a shelf project this week' },
  ],
  'owner-lender': [
    { _id: 'lm1', userId: 'owner-lender', content: 'Lends tools from her shared workshop and prefers returns with a charged battery' },
  ],
};

jest.mock('../../openai-client', () => ({
  getOpenAIClient: () => ({
    chat: { completions: { create: (...args: any[]) => mockCreate(...args) } },
  }),
  getChatModel: () => 'test-model',
}));

jest.mock('../../db/index', () => ({
  getDb: () => ({
    collection: async (name: string) => {
      if (name === 'usersandloobricates') {
        return { findOne: async (query: any) => mockUsers[query._id] || null };
      }
      if (name === 'messages') {
        return {
          find: (query: any) => {
            const userId = query?.$or?.[0]?.userId;
            return { toArray: async () => mockMessages[userId] || [] };
          },
        };
      }
      throw new Error(`unexpected collection ${name}`);
    },
  }),
}));

const borrower: Agent = {
  id: 'agt_b',
  kind: 'person',
  ownerId: 'owner-borrower',
  name: 'Bram',
  createdAt: '2026-12-01T00:00:00Z',
};
const lender: Agent = {
  id: 'agt_l',
  kind: 'person',
  ownerId: 'owner-lender',
  name: 'Lena',
  createdAt: '2026-12-01T00:00:00Z',
};
const resource: Resource = {
  id: 'res_1',
  kind: 'item',
  title: 'Cordless Drill',
  description: '18V drill with two batteries',
  tags: ['tools'],
  location: { label: 'Kreuzberg' },
  ownerAgentId: lender.id,
  lendingTerms: { free: false, deposit: 20, currency: '€', notes: 'Return with charged battery' },
  status: 'available',
  createdAt: '2026-12-01T00:00:00Z',
} as unknown as Resource;

describe('memory-grounded negotiation prompt', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    mockCreate.mockReset();
    process.env = {
      ...originalEnv,
      NODE_ENV: 'development',
      LLM_BASE_URL: 'http://llm.invalid/v1',
      LLM_API_KEY: 'test-key',
    };
    delete process.env.LOOBRARY_DISABLE_LLM;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('includes chosen companions and relevant Memory Bank notes in the LLM prompt', async () => {
    mockCreate.mockResolvedValue({
      choices: [
        {
          message: {
            content: JSON.stringify({
              terms: {
                pickup: 'Saturday 14:00',
                returnBy: 'Next Sunday',
                cost: '€0',
                exchange: 'Coffee',
                notes: 'Return with charged battery',
              },
              messages: [
                { from: 'borrower', action: 'propose', text: 'Logis here, speaking for Bram: I need the drill for a shelf project this week.' },
                { from: 'lender', action: 'counter', text: 'Harmoni here, Lena\'s Loob agent: happy to lend it if the battery comes back charged.' },
                { from: 'borrower', action: 'accept', text: 'Logis here, speaking for Bram: charged battery, Saturday afternoon works.' },
                { from: 'lender', action: 'confirm', text: 'Harmoni here, Lena\'s Loob agent: agreed — both humans need to confirm.' },
              ],
            }),
          },
        },
      ],
    });

    const draft = await generateNegotiationDraft(resource, borrower, lender, new Date('2026-12-23T12:00:00Z'));

    expect(mockCreate).toHaveBeenCalledTimes(1);
    const prompt = mockCreate.mock.calls[0][0].messages[1].content as string;
    expect(prompt).toContain("Bram's Loob agent speaks as Logis");
    expect(prompt).toContain("Lena's Loob agent speaks as Harmoni");
    expect(prompt).toContain('Needs a cordless drill for a shelf project this week');
    expect(prompt).toContain('prefers returns with a charged battery');
    expect(prompt).toContain('Builds community infrastructure');

    expect(draft.context).toEqual({
      borrowerCompanionId: 'logis',
      lenderCompanionId: 'harmoni',
      borrowerMemoryCount: 1,
      lenderMemoryCount: 1,
    });
    expect(draft.messages[0].text).not.toContain('Logis');
    expect(draft.messages[0].text).toContain('I need the drill for a shelf project this week.');
  });

  it('does not invent personal facts when the Memory Bank is empty', async () => {
    const originalBorrower = mockMessages['owner-borrower'];
    const originalLender = mockMessages['owner-lender'];
    mockMessages['owner-borrower'] = [];
    mockMessages['owner-lender'] = [];
    mockCreate.mockRejectedValue(new Error('LLM down'));

    try {
      const draft = await generateNegotiationDraft(resource, borrower, lender, new Date('2026-12-23T12:00:00Z'));
      const prompt = mockCreate.mock.calls[0][0].messages[1].content as string;
      expect(prompt).toContain('No Memory Bank notes are available');
      expect(draft.context?.borrowerMemoryCount).toBe(0);
      expect(draft.context?.lenderCompanionId).toBe('harmoni');
    } finally {
      mockMessages['owner-borrower'] = originalBorrower;
      mockMessages['owner-lender'] = originalLender;
    }
  });
});
