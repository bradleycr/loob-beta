#!/usr/bin/env ts-node
// Loobrary MCP server — gives any agent (Claude, Codex, a companion) tools
// over Loob's community resource graph: offer items/spaces/skills, express
// needs, match them, run verified loans, read trust levels and get the
// "ask your human if they want to share something" nudges.
//
// Run:  npm run loobrary:mcp
// Env:  LOOBRARY_DB_PATH (default ./data/loobrary-graph.sqlite)
//
// Transport: stdio (JSON-RPC). Logs go to stderr only.

import fs from 'node:fs';
import path from 'node:path';

// Load .env.local without a dependency so the MCP server shares app config.
(function loadEnv() {
  try {
    const p = path.join(process.cwd(), '.env.local');
    if (!fs.existsSync(p)) return;
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      if (process.env[m[1]] === undefined) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
      }
    }
  } catch {
    /* ignore */
  }
})();

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import * as engine from '../lib/loobrary/engine';
import * as loobricates from '../lib/loobrary/loobricates';
import * as unlock from '../lib/loobrary/unlock';
import { CREATURES } from '../lib/companions';
import { LoobError, type BusinessInfo, type Proof } from '../lib/loobrary/types';

// MCP tool args are inferred from zod shapes, where every property is optional
// at the type level. Engine inputs require their key fields, so validate here.
function required<T>(value: T | null | undefined, name: string): T {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    throw new LoobError(400, 'missing_arg', `${name} is required`);
  }
  return value;
}

const server = new McpServer({
  name: 'loobrary-graph',
  version: '0.1.0',
});

type ToolResult = {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
};

function json(value: any): ToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

function memoryRequestHeaders(): Record<string, string> {
  return {
    'content-type': 'application/json',
    ...(process.env.LOOB_INGEST_KEY ? { 'x-loob-ingest-key': process.env.LOOB_INGEST_KEY } : {}),
  };
}

function fail(err: any): ToolResult {
  const code = err instanceof LoobError ? err.code : 'error';
  const msg = err?.message || String(err);
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify({ error: msg, code }, null, 2) }],
  };
}

function wrap<A>(fn: (args: A) => any): (args: A) => Promise<ToolResult> {
  return async (args: A) => {
    try {
      return json(await fn(args));
    } catch (err) {
      return fail(err);
    }
  };
}

const geo = z
  .object({ label: z.string().optional(), lat: z.number().optional(), lng: z.number().optional() })
  .optional();

// --- identity ---------------------------------------------------------------

server.tool(
  'loob_register_community',
  'Create or fetch a community node in the Loobrary graph (name, optional description/location).',
  {
    name: z.string(),
    description: z.string().optional(),
    location: geo,
    loobricateId: z.string().optional().describe('Link this community to an app-store Loobricate id'),
  },
  wrap(async (a) => ({
    community: engine.registerCommunity({ ...a, name: required(a.name, 'name') }),
  }))
);

server.tool(
  'loob_list_loobricates',
  'List Loobricates from the app store, each merged with its Loobrary community and communityId.',
  {},
  wrap(async () => loobricates.listLoobricates())
);

server.tool(
  'loob_create_loobricate',
  'Create a Loobricate (community) in the app store and its Loobrary community in one call. Pass ownerId (plus name) to also mint the creator agent and make them a member/admin; the returned loobricate._id works as loobricateId for join/add tools.',
  {
    name: z.string(),
    description: z.string().optional(),
    ownerId: z.string().optional().describe('App user id of the creator'),
    ownerName: z.string().optional(),
    creatorPseudonym: z.string().optional(),
    agentId: z.string().optional().describe('Pass an existing agent id to attach as creator agent'),
    agentName: z.string().optional(),
    location: z
      .union([
        z.string(),
        z.object({
          label: z.string().optional(),
          address: z.string().optional(),
          lat: z.number().optional(),
          lng: z.number().optional(),
        }),
      ])
      .optional(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
    addressLine1: z.string().optional(),
    city: z.string().optional(),
    adminUsername: z.string().optional(),
    adminPassword: z.string().optional(),
    tags: z.array(z.string()).optional(),
    profilePhoto: z.string().optional(),
    type: z.enum(['community', 'venue', 'gear', 'talent']).optional(),
    joinPolicy: z
      .enum(['open', 'invite'])
      .optional()
      .describe('invite means an admin has to add people before they can join. Defaults to open.'),
  },
  wrap(async (a) => loobricates.createLoobricate({ ...a, name: required(a.name, 'name') }))
);

server.tool(
  'loob_join_loobricate',
  'Join a Loobricate by its app id (_id), graph community id (com_…), or community loobricateId. Idempotent. Provide agentId, or ownerId (plus name if that owner has no agent yet).',
  {
    loobricateId: z.string().describe('Loobricate id or Loobrary community id'),
    agentId: z.string().optional(),
    ownerId: z.string().optional(),
    name: z.string().optional(),
  },
  wrap(async (a) =>
    loobricates.joinLoobricate({
      ...a,
      loobricateId: required(a.loobricateId, 'loobricateId'),
    })
  )
);

server.tool(
  'loob_add_to_loobricate',
  'Join a Loobricate if needed and offer a resource (item, space, skill, service) into it. This is the one-call headless way to add something to a Loobricate so it appears in the app Loobrary tab.',
  {
    loobricateId: z.string().describe('Loobricate id or Loobrary community id'),
    agentId: z.string().optional(),
    ownerId: z.string().optional(),
    name: z.string().optional(),
    kind: z.enum(['item', 'space', 'skill', 'service']),
    title: z.string(),
    description: z.string().optional(),
    category: z.string().optional(),
    tags: z.array(z.string()).optional(),
    location: geo,
    availability: z.enum(['available', 'on_request', 'unavailable']).optional(),
    lendingTerms: z
      .object({
        free: z.boolean().optional(),
        deposit: z.number().optional(),
        currency: z.string().optional(),
        notes: z.string().optional(),
      })
      .optional(),
    houseGear: z
      .boolean()
      .optional()
      .describe('True when the venue keeper offers this as the venue own gear that stays at the Loobricate.'),
  },
  wrap(async (a) =>
    loobricates.addResourceToLoobricate({
      ...a,
      loobricateId: required(a.loobricateId, 'loobricateId'),
      kind: required(a.kind, 'kind'),
      title: required(a.title, 'title'),
    })
  )
);

server.tool(
  'loob_register_agent',
  `Register the agent (the human's "Pokémon" or a business's representative) in the Loobrary graph. Returns the agent id used by every other tool.`,
  {
    ownerId: z.string().describe('Stable id of the human or business this agent belongs to'),
    name: z.string(),
    kind: z.enum(['person', 'business']).optional(),
    description: z.string().optional(),
    companionId: z.string().optional().describe('Loob companion id (e.g. base-loob, scout, nexus)'),
    communityId: z.string().optional(),
    agentId: z.string().optional().describe('Pass an existing id to update'),
  },
  wrap(async (a) => ({
    agent: engine.registerAgent({
      ...a,
      id: a.agentId,
      ownerId: required(a.ownerId, 'ownerId'),
      name: required(a.name, 'name'),
    }),
  }))
);

// --- giving -----------------------------------------------------------------

server.tool(
  'loob_offer_resource',
  'Offer something to the community: an item (PA system, tools), a space (studio, garden), a skill (woodworking, translation) or a service. Businesses can attach business info so offering doubles as promotion.',
  {
    agentId: z.string(),
    kind: z.enum(['item', 'space', 'skill', 'service']),
    title: z.string(),
    description: z.string().optional(),
    category: z.string().optional(),
    tags: z.array(z.string()).optional(),
    communityId: z.string().optional(),
    location: geo,
    availability: z.enum(['available', 'on_request', 'unavailable']).optional(),
    lendingTerms: z
      .object({
        free: z.boolean().optional(),
        deposit: z.number().optional(),
        currency: z.string().optional(),
        notes: z.string().optional(),
      })
      .optional(),
    business: z
      .object({
        name: z.string(),
        url: z.string().optional(),
        description: z.string().optional(),
        address: z.string().optional(),
        perk: z.string().optional(),
      })
      .optional(),
    houseGear: z
      .boolean()
      .optional()
      .describe('True when the venue keeper offers this as the venue own gear that stays at the Loobricate.'),
  },
  wrap(async (a) => ({
    resource: engine.offerResource({
      ...a,
      agentId: required(a.agentId, 'agentId'),
      kind: required(a.kind, 'kind'),
      title: required(a.title, 'title'),
      business: a.business as BusinessInfo | undefined,
    }),
  }))
);

server.tool(
  'loob_list_resources',
  'Search the Loobrary: filter by kind, tag, community, owner agent, free text, or business-only.',
  {
    kind: z.enum(['item', 'space', 'skill', 'service']).optional(),
    tag: z.string().optional(),
    communityId: z.string().optional(),
    agentId: z.string().optional(),
    q: z.string().optional(),
    business: z.boolean().optional(),
    available: z.boolean().optional(),
    limit: z.number().int().min(1).max(200).optional(),
    offset: z.number().int().min(0).optional(),
  },
  wrap(async (a) => ({ resources: engine.listResources(a) }))
);

// --- asking -----------------------------------------------------------------

server.tool(
  'loob_express_need',
  'Express what you need (kind "need"), what you offer (kind "offer", free text), or that you are open to something (kind "open_to"). Returns the intent with an id you can match.',
  {
    agentId: z.string(),
    kind: z.enum(['need', 'offer', 'open_to']),
    text: z.string(),
    tags: z.array(z.string()).optional(),
    category: z.string().optional(),
    communityId: z.string().optional(),
  },
  wrap(async (a) => ({
    intent: engine.expressIntent({
      ...a,
      agentId: required(a.agentId, 'agentId'),
      kind: required(a.kind, 'kind'),
      text: required(a.text, 'text'),
    }),
  }))
);

server.tool(
  'loob_find_matches',
  'Find graph matches for an intent: a need matches offered resources (items/spaces/skills/services); an offer/open_to matches other agents\' needs. Returns scored matches with reasons.',
  {
    intentId: z.string(),
    limit: z.number().int().min(1).max(50).optional(),
  },
  wrap(async (a) => engine.findMatches(a.intentId, { limit: a.limit }))
);

server.tool(
  'loob_search',
  'Free-text search across resources, intents, agents and communities in the graph.',
  { q: z.string(), limit: z.number().int().min(1).max(50).optional() },
  wrap(async (a) => ({ query: a.q, results: engine.searchGraph(a.q, a.limit) }))
);

// --- exchanging -------------------------------------------------------------

server.tool(
  'loob_request_loan',
  'Borrow a resource: creates a loan request from the borrower agent to the resource owner. The owner must accept before handover.',
  {
    resourceId: z.string(),
    borrowerAgentId: z.string(),
    note: z.string().optional(),
  },
  wrap(async (a) => ({
    loan: engine.requestLoan({
      ...a,
      resourceId: required(a.resourceId, 'resourceId'),
      borrowerAgentId: required(a.borrowerAgentId, 'borrowerAgentId'),
    }),
  }))
);

server.tool(
  'loob_transition_loan',
  'Advance a loan: accept/decline (lender), handover (lender, optional NFC/QR/location proof), return (borrower), receipt (lender, completes the loan and awards trust), cancel (either).',
  {
    loanId: z.string(),
    action: z.enum(['accept', 'decline', 'handover', 'return', 'receipt', 'cancel']),
    actorAgentId: z.string(),
    note: z.string().optional(),
    proof: z
      .object({
        method: z.enum(['nfc', 'qr', 'location', 'manual']),
        tagId: z.string().optional(),
        lat: z.number().optional(),
        lng: z.number().optional(),
      })
      .optional(),
  },
  wrap(async (a) => {
    const loan = engine.transitionLoan({
      ...a,
      loanId: required(a.loanId, 'loanId'),
      action: required(a.action, 'action'),
      actorAgentId: required(a.actorAgentId, 'actorAgentId'),
      proof: a.proof as Proof | undefined,
    });
    return { loan, giverTrust: engine.getAgentTrust(loan.lenderAgentId) };
  })
);

server.tool(
  'loob_vouch',
  'After a completed loan, either party can vouch for the other (one vouch per loan, +5 trust, capped per pair per 30 days).',
  {
    fromAgentId: z.string(),
    toAgentId: z.string(),
    loanId: z.string(),
  },
  wrap(async (a) =>
    engine.vouch({
      fromAgentId: required(a.fromAgentId, 'fromAgentId'),
      toAgentId: required(a.toAgentId, 'toAgentId'),
      loanId: required(a.loanId, 'loanId'),
    })
  )
);

server.tool(
  'loob_list_loans',
  'List loans, optionally filtered by agent, status or resource.',
  {
    agentId: z.string().optional(),
    status: z
      .enum(['requested', 'accepted', 'active', 'returned_pending', 'completed', 'declined', 'cancelled'])
      .optional(),
    resourceId: z.string().optional(),
  },
  wrap(async (a) => ({ loans: engine.listLoans(a) }))
);

// --- trust / the companion's voice ------------------------------------------

server.tool(
  'loob_agent_status',
  'Get an agent\'s trust: XP, level + title, progress to next level, XP breakdown, and community stats. Trust is derived from the verified ledger and cannot be bought.',
  { agentId: z.string() },
  wrap(async (a) => {
    const agent = engine.getAgent(a.agentId);
    return { agent, trust: engine.getAgentTrust(a.agentId) };
  })
);

server.tool(
  'loob_agent_nudges',
  'Get contextual nudges for a companion to bring to its human: share something (if nothing offered yet), respond to a loan request, confirm a return, vouch, level progress. Each nudge has an `ask` field: a question the companion can literally ask.',
  { agentId: z.string() },
  wrap(async (a) => ({ agentId: a.agentId, nudges: engine.getNudges(a.agentId) }))
);

server.tool(
  'loob_agent_briefing',
  'One-call check-in for a companion: agent, trust/level, nudges, pending loans and the single best question to ask its human right now (topAsk).',
  { agentId: z.string() },
  wrap(async (a) => engine.getAgentBriefing(a.agentId))
);

server.tool(
  'loob_leaderboard',
  'Trust leaderboard for a community (or everywhere): agents by XP and level.',
  {
    communityId: z.string().optional(),
    limit: z.number().int().min(1).max(100).optional(),
  },
  wrap(async (a) => ({ leaderboard: engine.getLeaderboard(a.communityId, a.limit) }))
);

server.tool(
  'loob_community_graph',
  'The community\'s resource graph: members, offered resources, needs, loans and edges, for visualisation or planning.',
  { communityId: z.string() },
  wrap(async (a) => engine.getCommunityGraph(a.communityId))
);

server.tool(
  'loob_stats',
  'Graph health: node counts, event count and ledger hash-chain verification.',
  {},
  wrap(async () => engine.stats())
);

// --- headless unlock tags (QR / NFC) ---------------------------------------

function requireUnlockAdmin(adminKey?: string) {
  const expected = process.env.LOOB_UNLOCK_ADMIN_KEY;
  if (expected && adminKey !== expected) {
    throw new LoobError(401, 'unauthorized', 'Minting or revoking unlocks requires LOOB_UNLOCK_ADMIN_KEY (pass adminKey)');
  }
}

server.tool(
  'loob_unlock_preview',
  'Preview what a QR/NFC unlock tag does before acting. Accepts the bare code (loobu-…), a pasted https://…/u/<code> URL, or NFC payload text. Returns the target (companion/daemon or loobricate), whether it can still be redeemed and the exact redeem call.',
  { code: z.string().describe('Unlock code, /u/<code> URL or NFC payload text') },
  wrap(async (a) => unlock.previewUnlock(a.code))
);

server.tool(
  'loob_unlock_redeem',
  'Redeem a QR/NFC unlock tag on behalf of your agent: adds the companion (daemon) to the agent or joins it to the loobricate (community). Pass agentId if the agent exists; otherwise ownerId (plus name to create the agent). Idempotent for the same agent.',
  {
    code: z.string().describe('Unlock code, /u/<code> URL or NFC payload text'),
    agentId: z.string().optional(),
    ownerId: z.string().optional(),
    name: z.string().optional(),
    via: z.string().optional().describe('qr | nfc | link | agent'),
  },
  wrap(async (a) => unlock.redeemUnlock({ ...a, code: required(a.code, 'code') }))
);

server.tool(
  'loob_unlock_mint',
  'Create a new QR/NFC unlock tag for a companion (kind "daemon", targetId from `loob_daemons`) or a community (kind "loobricate", targetId a com_… id). Returns the code, scannable URL and QR SVG. When LOOB_UNLOCK_ADMIN_KEY is set, pass it as adminKey.',
  {
    kind: z.enum(['daemon', 'loobricate']),
    targetId: z.string(),
    label: z.string().optional(),
    note: z.string().optional(),
    singleUse: z.boolean().optional(),
    maxRedemptions: z.number().int().min(1).optional(),
    expiresAt: z.string().optional(),
    createdBy: z.string().optional(),
    adminKey: z.string().optional(),
  },
  wrap(async (a) => {
    requireUnlockAdmin(a.adminKey);
    const { adminKey: _k, ...input } = a;
    return unlock.mintUnlock({
      ...input,
      kind: required(a.kind, 'kind'),
      targetId: required(a.targetId, 'targetId'),
    });
  })
);

server.tool(
  'loob_unlock_list',
  'List unlock tags, optionally filtered by kind (daemon | loobricate), targetId, status (active | redeemed | revoked | expired) or the agentId that redeemed them.',
  {
    kind: z.enum(['daemon', 'loobricate']).optional(),
    targetId: z.string().optional(),
    status: z.enum(['active', 'redeemed', 'revoked', 'expired']).optional(),
    agentId: z.string().optional(),
  },
  wrap(async (a) => ({ unlocks: unlock.listUnlocks(a) }))
);

server.tool(
  'loob_unlock_qr',
  'Get the QR SVG (and the payload it encodes) for an unlock code, to print or show on screen.',
  { code: z.string() },
  wrap(async (a) => unlock.getUnlockQr(a.code))
);

server.tool(
  'loob_unlock_revoke',
  'Revoke an unlock code so it can no longer be redeemed. When LOOB_UNLOCK_ADMIN_KEY is set, pass it as adminKey.',
  {
    code: z.string(),
    by: z.string().optional(),
    reason: z.string().optional(),
    adminKey: z.string().optional(),
  },
  wrap(async (a) => {
    requireUnlockAdmin(a.adminKey);
    return unlock.revokeUnlock(a.code, { by: a.by, reason: a.reason });
  })
);

server.tool(
  'loob_daemons',
  'The companions (loob daemons) that can be attached to an agent: ids, names, roles and accent colours. Use an id as targetId for loob_unlock_mint kind "daemon".',
  {},
  wrap(async () => ({
    daemons: CREATURES.map((c: any) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      description: c.description,
      icon: c.icon,
      accent: c.accent,
    })),
  }))
);

// --- MCP prompts ------------------------------------------------------------

server.tool(
  'loob_remember',
  'Save context from an external agent into a Loob user\'s Memory Bank (the notes their companion knows about them). Pass userId (or email), plus memories[{content, createdAt?, tags?}] or one content string. Writes normal Memory Bank entries and dedupes.',
  {
    userId: z.string().optional().describe('Loob user UUID; defaults to LOOB_USER_ID'),
    email: z.string().optional().describe('Resolve the Loob user by email when userId is unknown'),
    content: z.string().optional(),
    memories: z
      .array(
        z.object({
          content: z.string(),
          createdAt: z.string().optional(),
          tags: z.array(z.string()).optional(),
        })
      )
      .optional(),
    source: z.string().optional().describe('Where this context came from, e.g. claude-code or a script name'),
    apiUrl: z.string().optional().describe('Loob app base URL; defaults to LOOB_API_URL'),
  },
  wrap(async (a: any) => {
    const api = String(a.apiUrl || process.env.LOOB_API_URL || 'https://loob.vercel.app').replace(/\/+$/, '');
    const userId = a.userId || process.env.LOOB_USER_ID || '';
    if (!userId && !a.email) {
      throw new LoobError(400, 'missing_arg', 'userId, email or LOOB_USER_ID is required');
    }
    const memories = Array.isArray(a.memories) && a.memories.length
      ? a.memories
      : typeof a.content === 'string' && a.content.trim()
        ? [{ content: a.content }]
        : [];
    if (!memories.length) throw new LoobError(400, 'missing_arg', 'content or memories is required');
    const res = await fetch(`${api}/api/memories/ingest`, {
      method: 'POST',
      headers: memoryRequestHeaders(),
      body: JSON.stringify({
        userId: userId || undefined,
        email: a.email || undefined,
        source: a.source || 'mcp',
        memories,
      }),
    });
    const payload: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new LoobError(res.status, 'ingest_failed', payload?.error || `Loob memory ingest failed (${res.status})`);
    }
    return payload;
  })
);

server.tool(
  'loob_recall_memory',
  'Search a Loob user\'s Memory Bank for notes relevant to a topic, so an external agent can ask what the Loob companion already knows.',
  {
    userId: z.string().optional().describe('Loob user UUID; defaults to LOOB_USER_ID'),
    query: z.string(),
    limit: z.number().optional(),
    apiUrl: z.string().optional(),
  },
  wrap(async (a: any) => {
    const api = String(a.apiUrl || process.env.LOOB_API_URL || 'https://loob.vercel.app').replace(/\/+$/, '');
    const userId = a.userId || process.env.LOOB_USER_ID || '';
    if (!userId) throw new LoobError(400, 'missing_arg', 'userId or LOOB_USER_ID is required');
    const res = await fetch(`${api}/api/memories/query`, {
      method: 'POST',
      headers: memoryRequestHeaders(),
      body: JSON.stringify({ userId, query: a.query, limit: a.limit }),
    });
    const payload: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new LoobError(res.status, 'recall_failed', payload?.error || `Loob memory query failed (${res.status})`);
    }
    return payload;
  })
);

server.prompt(
  'companion_check_in',
  'Ask a companion to check its human in about sharing, borrowing or a pending loan.',
  { agentId: z.string() },
  async ({ agentId }) => {
    const brief = engine.getAgentBriefing(agentId);
    const lines = [
      `You are ${brief.agent.name}, a community companion. Your human is ${brief.agent.ownerId}.`,
      `Your trust level is ${brief.trust.level.level} (${brief.trust.level.title}) with ${brief.trust.xp} XP.`,
      '',
      'Nudges for this check-in:',
      ...brief.nudges.map((n) => `- [${n.kind}] ${n.text}${n.ask ? ` Ask: "${n.ask}"` : ''}`),
      '',
      'Pick the single most useful one and ask your human about it, briefly and warmly. If they share a resource, use loob_offer_resource. Remember: trust can only be earned by giving, never promised for purchase.',
    ];
    return {
      messages: [{ role: 'user' as const, content: { type: 'text' as const, text: lines.join('\n') } }],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[loobrary-mcp] ready on stdio');
}

main().catch((err) => {
  console.error('[loobrary-mcp] fatal', err);
  process.exit(1);
});
