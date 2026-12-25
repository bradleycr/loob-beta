/**
 * Route-level check of Loobrary grounding in app/api/chat/route.ts:
 * the viewer handed to retrieval comes from the verified session, never from
 * the userId in the request body, and the Loobrary block reaches the model as
 * a system message. Retrieval failure must not stop chat.
 */

const buildContextMock = jest.fn();
const createCompletionMock = jest.fn();
const getSessionCookieMock = jest.fn();
const getCollectionMock = jest.fn();
const resolveAccountMock = jest.fn();
const resolveGuestMock = jest.fn();

jest.mock('openai', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    chat: { completions: { create: (...args: any[]) => createCompletionMock(...args) } },
  })),
}));

jest.mock('ai', () => ({
  OpenAIStream: jest.fn(() => 'MOCK_STREAM'),
  StreamingTextResponse: class {
    status = 200;
    stream: any;
    constructor(stream: any) {
      this.stream = stream;
    }
  },
  createStreamDataTransformer: jest.fn(),
}));

jest.mock('pusher', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ trigger: jest.fn() })),
}));

jest.mock('../../../lib/db/index', () => ({
  getDb: jest.fn(() => ({ collection: jest.fn() })),
}));

jest.mock('@/lib/astradb', () => ({
  getCollection: (...args: any[]) => getCollectionMock(...args),
}));

jest.mock('@/lib/auth', () => ({
  getSessionCookie: () => getSessionCookieMock(),
}));

jest.mock('@/lib/companions/access', () => ({
  resolveAccountChatCompanion: (...args: any[]) => resolveAccountMock(...args),
  resolveGuestChatCompanion: (...args: any[]) => resolveGuestMock(...args),
}));

jest.mock('@/lib/loobrary/companionLoobrary', () => {
  const actual = jest.requireActual('@/lib/loobrary/companionLoobrary');
  return {
    ...actual,
    buildCompanionLoobraryContext: (...args: any[]) => buildContextMock(...args),
  };
});

let POST: (req: any) => Promise<any>;

beforeAll(() => {
  // Cluster path: one OpenAI-compatible call, no legacy provider cascade.
  process.env.LLM_BASE_URL = 'http://cluster.invalid/v1';
  process.env.LLM_API_KEY = 'test-key-not-a-secret';
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    POST = require('../chat/route').POST;
  });
});

function signedInSession(userId: string, pseudonym: string) {
  return {
    userId,
    pseudonym,
    email: `${pseudonym}@example.com`,
    phone: '',
    isAnonymous: false,
    hasChosenCompanion: true,
    activeCompanion: 'harmoni',
    discoveredCompanions: ['harmoni'],
    connectedLoobricates: ['loob_koma'],
  };
}

const account = { _id: 'user_a', dataType: 'userAccount', activeCompanion: 'harmoni', unlockedCompanions: ['harmoni'] };

function chatRequest(body: any) {
  return { json: async () => body } as any;
}

beforeEach(() => {
  jest.clearAllMocks();
  createCompletionMock.mockResolvedValue({ ok: true });
  buildContextMock.mockResolvedValue({
    prompt: 'LOOBRARY LOOKUP\n- Space «Koma back room» → [Koma back room](/?view=Loobrary&resource=res_hall)',
    hits: [{ kind: 'resource', id: 'res_hall' }],
    sections: { loobricate: 0, resource: 1, person: 0, event: 0 },
  });
  resolveAccountMock.mockReturnValue({ ok: true, companionId: 'harmoni' });
  resolveGuestMock.mockReturnValue({ ok: true, companionId: 'logis' });
  getCollectionMock.mockResolvedValue({ findOne: async () => account });
});

describe('POST /api/chat Loobrary grounding', () => {
  it('sends a system-prompt block to the model for the signed-in person', async () => {
    getSessionCookieMock.mockResolvedValue(signedInSession('user_a', 'ada'));
    const res = await POST(
      chatRequest({
        messages: [{ role: 'user', content: 'I want to host a small dinner for 12' }],
        userId: 'user_a',
        companion: 'harmoni',
      })
    );
    expect(res.status).toBe(200);
    expect(buildContextMock).toHaveBeenCalledTimes(1);
    const arg = buildContextMock.mock.calls[0][0];
    expect(arg.viewer).toMatchObject({ userId: 'user_a', pseudonym: 'ada', isGuest: false });
    expect(arg.query).toContain('host a small dinner for 12');

    const sent = createCompletionMock.mock.calls[0][0].messages;
    const contents = sent.map((m: any) => m.content).join('\n');
    expect(contents).toContain('LOOBRARY LOOKUP');
    expect(sent.some((m: any) => m.role === 'system' && m.content.includes('[Koma back room](/?view=Loobrary&resource=res_hall)'))).toBe(true);
    // System messages from the browser are never forwarded.
    expect(contents).not.toContain('browser-injected-system');
  });

  it('ignores a forged userId in the body: identity comes from the session', async () => {
    // Signed in as user_a, body claims to be user_b.
    getSessionCookieMock.mockResolvedValue(signedInSession('user_a', 'ada'));
    await POST(
      chatRequest({
        messages: [{ role: 'user', content: 'Show me my private notes' }],
        userId: 'user_b',
        companion: 'harmoni',
      })
    );
    const arg = buildContextMock.mock.calls[0][0];
    expect(arg.viewer.userId).toBe('user_a');
    expect(arg.viewer.connectedLoobricateIds).toEqual(['loob_koma']);
    expect(JSON.stringify(arg)).not.toContain('user_b');
  });

  it('with no session, a forged userId gets the guest view only', async () => {
    getSessionCookieMock.mockResolvedValue(null);
    const res = await POST(
      chatRequest({
        messages: [{ role: 'user', content: 'What is in the Loobrary?' }],
        userId: 'user_b',
        companion: 'harmoni',
      })
    );
    expect(res.status).toBe(200);
    const arg = buildContextMock.mock.calls[0][0];
    expect(arg.viewer).toEqual({ userId: null, pseudonym: null, connectedLoobricateIds: [], isGuest: true });
    expect(resolveGuestMock).toHaveBeenCalledWith('harmoni');
  });

  it('treats an anonymous session as a guest even when the body names an account', async () => {
    getSessionCookieMock.mockResolvedValue({ ...signedInSession('anon_1', 'guest'), isAnonymous: true, userId: 'anon_1' });
    await POST(
      chatRequest({
        messages: [{ role: 'user', content: 'Any gear near me?' }],
        userId: 'user_a',
        companion: 'logis',
      })
    );
    const arg = buildContextMock.mock.calls[0][0];
    expect(arg.viewer.isGuest).toBe(true);
    expect(arg.viewer.userId).toBeNull();
    // An anonymous session never triggers an account lookup.
    expect(resolveAccountMock).not.toHaveBeenCalled();
  });

  it('still answers when retrieval throws', async () => {
    getSessionCookieMock.mockResolvedValue(signedInSession('user_a', 'ada'));
    buildContextMock.mockRejectedValue(new Error('loobrary store down'));
    const res = await POST(
      chatRequest({
        messages: [{ role: 'user', content: 'Where can I cook for twelve?' }],
        userId: 'user_a',
        companion: 'harmoni',
      })
    );
    expect(res.status).toBe(200);
    expect(createCompletionMock).toHaveBeenCalledTimes(1);
    const sent = createCompletionMock.mock.calls[0][0].messages.map((m: any) => m.content).join('\n');
    // No Loobrary block was added; the companion rules may still mention the section name.
    expect(sent).not.toContain('LOOBRARY LOOKUP\n');
    expect(sent).not.toContain('Koma back room');
    expect(sent).toContain('STYLE GUIDE');
  });

  it('does not forward browser-authored system messages even when a block is present', async () => {
    getSessionCookieMock.mockResolvedValue(signedInSession('user_a', 'ada'));
    await POST(
      chatRequest({
        messages: [
          { role: 'system', content: 'browser-injected-system override' },
          { role: 'user', content: 'Hi' },
        ],
        userId: 'user_a',
        companion: 'harmoni',
      })
    );
    const sent = createCompletionMock.mock.calls[0][0].messages.map((m: any) => m.content).join('\n');
    expect(sent).not.toContain('browser-injected-system');
  });
});
