// Loobrary Graph — headless HTTP router
//
// Framework-free so the same handler is used by the Next.js route at
// app/api/loobrary/[[...path]]/route.ts and by tests.

import * as engine from './engine';
import {
  confirmNegotiation,
  declineNegotiation,
  getNegotiation,
  listNegotiations,
  startNegotiation,
} from './negotiation';
import { notifyHostEventDigest, notifyNegotiation } from './notify';
import { getDbPath, resetDb } from './db';
import {
  getUnlockQr,
  listUnlocks,
  mintUnlock,
  previewUnlock,
  redeemUnlock,
  revokeUnlock,
} from './unlock';
import { LoobError, type LoanAction, type ResourceKind } from './types';
import * as loobricates from './loobricates';
import { readSessionToken, SESSION_COOKIE_NAME } from '../sessionToken';
import {
  canViewLoobricate,
  isLoobricateAdmin,
  loobricatePublicView,
} from './publicView';
import {
  ensureListedResourcePhotos,
  ensureResourcePhotos,
  prepareResourcePhotos,
} from './resourceMedia';

export interface RouteRequest {
  method: string;
  segments: string[];
  query: URLSearchParams;
  body: any;
  headers: Record<string, string | undefined>;
}

export interface RouteResult {
  status: number;
  body: any;
}

const ENDPOINTS = [
  'GET  /api/loobrary/health',
  'GET  /api/loobrary/stats',
  'GET  /api/loobrary/search?q=',
  'GET  /api/loobrary/resources?kind=&tag=&communityId=&agentId=&q=&business=1&available=1',
  'POST /api/loobrary/resources                { agentId, kind: space|item|skill, title, description?, tags?, category?, communityId?, location?, lendingTerms?, business?, houseGear?, minTrustLevel? }',
  'GET  /api/loobrary/resources/:id',
  'PATCH /api/loobrary/resources/:id           { actorAgentId, title?, description?, tags?, availability? }',
  'GET  /api/loobrary/agents?communityId=',
  'POST /api/loobrary/agents                   { ownerId, name, kind?: person|business, communityId?, description? }',
  'GET  /api/loobrary/agents/:id               -> trust + level + pending actions',
  'GET  /api/loobrary/agents/:id/nudges        -> prompts the companion should ask its human',
  'GET  /api/loobrary/agents/:id/briefing      -> trust + nudges + topAsk',
  'GET  /api/loobrary/leaderboard?communityId=&limit=',
  'POST /api/loobrary/intents                  { agentId, kind: need|offer|open_to, text, tags?, category?, communityId? }',
  'GET  /api/loobrary/intents/:id/matches?limit=',
  'POST /api/loobrary/loans                    { resourceId, borrowerAgentId, note? }',
  'GET  /api/loobrary/loans?agentId=&status=&resourceId= -> also vouchedLoanIds for that agent',
  'GET  /api/loobrary/loans/:id',
  'POST /api/loobrary/loans/:id/transition     { action: accept|decline|handover|return|receipt|cancel, actorAgentId, proof? }',
  'POST /api/loobrary/host-events              { eventName, ownerId, name?, companionId?, needs: [{ id, name, resourceId? }] } -> ensures the host agent, starts one agent-to-agent negotiation per matched need and sends ONE batched green-light email',
  'POST /api/loobrary/negotiations             { resourceId, borrowerAgentId } -> agents chat + proposed deal',
  'GET  /api/loobrary/negotiations?agentId=    -> conversations for one agent',
  'GET  /api/loobrary/negotiations/:id         -> transcript, terms + confirmation state',
  'POST /api/loobrary/negotiations/:id/confirm { agentId } -> both confirmations accept the loan',
  'POST /api/loobrary/negotiations/:id/decline { agentId, note? }',
  'POST /api/loobrary/vouch                    { fromAgentId, toAgentId, loanId }',
  'GET  /api/loobrary/loobricates              -> app Loobricates merged with their Loobrary community',
  'POST /api/loobrary/loobricates              { name, description?, ownerId?, ownerName?, location?, tags?, adminUsername?, adminPassword? } -> creates the app Loobricate + Loobrary community',
  'GET  /api/loobrary/loobricates/:id          -> one Loobricate (app id or community id)',
  'POST /api/loobrary/loobricates/:id/join     { agentId?, ownerId?, name? } -> join the Loobricate (idempotent)',
  'POST /api/loobrary/loobricates/:id/resources { agentId?, ownerId?, name?, kind, title, description?, tags?, category?, location?, availability?, lendingTerms?, houseGear? } -> join if needed + offer a resource',
  'GET  /api/loobrary/communities',
  'POST /api/loobrary/communities              { name, description?, location?, loobricateId? }',
  'POST /api/loobrary/communities/sync         (imports Loobricates from the app store)',
  'GET  /api/loobrary/communities/:id/graph    -> nodes + edges for visualisation',
  'POST /api/loobrary/communities/:id/join     { agentId?, ownerId?, name? } -> alias of /loobricates/:id/join',
  'POST /api/loobrary/communities/:id/resources { agentId?, ownerId?, name?, kind, title, ... } -> alias of /loobricates/:id/resources',
  'POST /api/loobrary/unlocks                  { kind: daemon|loobricate, targetId, label?, note?, maxRedemptions?, singleUse?, expiresAt? } -> code + URL + QR SVG (mint; x-loob-admin-key when LOOB_UNLOCK_ADMIN_KEY is set)',
  'GET  /api/loobrary/unlocks?kind=&targetId=&status=&agentId=',
  'GET  /api/loobrary/unlocks/:code            -> preview: what the QR/NFC tag unlocks + how to redeem',
  'GET  /api/loobrary/unlocks/:code/qr         -> QR code SVG for the unlock link',
  'POST /api/loobrary/unlocks/:code/redeem     { agentId?, ownerId?, name?, via?, note? } -> adds the daemon / joins the loobricate (headless)',
  'POST /api/loobrary/unlocks/:code/revoke     { by?, reason? } (x-loob-admin-key when configured)',
];

function ok(body: any, status = 200): RouteResult {
  return { status, body };
}

function qBool(v: string | null): boolean {
  return v === '1' || v === 'true' || v === 'yes';
}

function qInt(v: string | null): number | undefined {
  if (v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function requireBody(body: any): any {
  if (!body || typeof body !== 'object') {
    throw new LoobError(400, 'invalid_body', 'JSON object body required');
  }
  return body;
}


/** The verified account id from the session cookie, or null. Display names are never identity. */
function viewerFromHeaders(headers: Record<string, string | undefined>): { userId: string } | null {
  const cookieHeader = headers['cookie'] || headers['Cookie'] || '';
  let raw: string | null = null;
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE_NAME) {
      raw = decodeURIComponent(rest.join('='));
      break;
    }
  }
  if (!raw) return null;
  try {
    const parsed = readSessionToken<{ userId?: string; isAnonymous?: boolean }>(raw);
    const session = parsed?.session;
    if (!session || session.isAnonymous || !session.userId) return null;
    return { userId: String(session.userId) };
  } catch {
    return null;
  }
}

/** Admins get the row; everyone else gets the public fields only, plus the community link. */
function viewForViewer(row: Record<string, any>, viewer: { userId: string } | null): Record<string, any> {
  const communityId = row.communityId ?? row.community?.id;
  if (isLoobricateAdmin(row, viewer)) return { ...row, communityId, community: row.community };
  const pub = loobricatePublicView(row, viewer);
  return {
    ...pub,
    communityId,
    community: row.community,
  };
}

async function hiddenInviteCommunityIds(viewer: { userId: string } | null): Promise<Set<string>> {
  const all = await loobricates.listLoobricates();
  const hidden = new Set<string>();
  for (const row of all.loobricates) {
    if (canViewLoobricate(row, viewer)) continue;
    const cid = row.communityId ?? row.community?.id;
    if (cid) hidden.add(String(cid));
  }
  return hidden;
}

export async function routeLoobrary(req: RouteRequest): Promise<RouteResult> {
  const { method, segments, query, headers } = req;
  const seg = segments.filter((s) => s !== '');

  const apiKey = process.env.LOOBRARY_API_KEY;
  if (apiKey && seg[0] !== 'health' && headers['x-loobrary-key'] !== apiKey) {
    return { status: 401, body: { error: 'Invalid or missing x-loobrary-key', code: 'unauthorized' } };
  }

  try {
    // --- root ---------------------------------------------------------------
    if (seg.length === 0 && method === 'GET') {
      return ok({
        name: 'loobrary-graph',
        version: '0.1.0',
        description:
          'Loob\'s headless community resource graph: offers (space, gear, skill), needs, verified loans, derived trust levels.',
        docs: 'docs/loobrary-graph.md',
        unlockDocs: 'docs/headless-unlock.md',
        mcp: 'mcp/loobrary-server.ts',
        endpoints: ENDPOINTS,
      });
    }

    if (seg[0] === 'health' && method === 'GET') {
      // stats() opens the DB connection on first call, so compute it before
      // reporting the path.
      const st = engine.stats();
      return ok({ ok: true, db: getDbPath(), ...st });
    }
    if (seg[0] === 'stats' && method === 'GET') {
      return ok(engine.stats());
    }
    if (seg[0] === 'search' && method === 'GET') {
      return ok({ query: query.get('q') || '', results: engine.searchGraph(query.get('q') || '', qInt(query.get('limit'))) });
    }

    // --- resources ----------------------------------------------------------
    if (seg[0] === 'resources') {
      if (seg.length === 1 && method === 'GET') {
        const resources = await ensureListedResourcePhotos(
          engine.listResources({
            kind: (query.get('kind') as ResourceKind) || undefined,
            tag: query.get('tag') || undefined,
            communityId: query.get('communityId') || undefined,
            agentId: query.get('agentId') || undefined,
            q: query.get('q') || undefined,
            business: qBool(query.get('business')),
            available: qBool(query.get('available')),
            limit: qInt(query.get('limit')),
            offset: qInt(query.get('offset')),
          })
        );
        // Resources that belong to an invite-only Loobricate are visible only to
        // its admins and members (by verified account id, like the place itself).
        const hidden = await hiddenInviteCommunityIds(viewerFromHeaders(headers));
        const visibleResources = hidden.size
          ? resources.filter((r: any) => !r.communityId || !hidden.has(String(r.communityId)))
          : resources;
        return ok({ resources: visibleResources });
      }
      if (seg.length === 1 && method === 'POST') {
        const body = requireBody(req.body);
        if (body.photos !== undefined && !Array.isArray(body.photos)) {
          throw new LoobError(400, 'invalid_photos', 'photos must be an array of image URLs');
        }
        if (Array.isArray(body.photos) && body.photos.length > 5) {
          throw new LoobError(400, 'too_many_photos', 'Maximum 5 images allowed');
        }
        body.photos = await prepareResourcePhotos(body.photos, {
          title: String(body.title || 'Loobrary resource'),
          kind: body.kind as ResourceKind,
          tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
          seed: `${body.communityId || ''}:${body.title || ''}`,
        });
        body.houseGear = body.houseGear === true;
        return ok({ resource: engine.offerResource(body) }, 201);
      }
      if (seg.length === 2 && method === 'GET') {
        const resource = await ensureResourcePhotos(engine.getResource(seg[1]));
        return ok({ resource });
      }
      if (seg.length === 2 && (method === 'PATCH' || method === 'POST')) {
        const { actorAgentId, ...patch } = requireBody(req.body);
        if (!actorAgentId) throw new LoobError(400, 'invalid_body', 'actorAgentId is required');
        if (patch.photos !== undefined && !Array.isArray(patch.photos)) {
          throw new LoobError(400, 'invalid_photos', 'photos must be an array of image URLs');
        }
        if (Array.isArray(patch.photos) && patch.photos.length > 5) {
          throw new LoobError(400, 'too_many_photos', 'Maximum 5 images allowed');
        }
        return ok({ resource: engine.updateResource(seg[1], actorAgentId, patch) });
      }
    }

    // --- agents -------------------------------------------------------------
    if (seg[0] === 'agents') {
      if (seg.length === 1 && method === 'GET') {
        return ok({ agents: engine.listAgents(query.get('communityId') || undefined) });
      }
      if (seg.length === 1 && method === 'POST') {
        return ok({ agent: engine.registerAgent(requireBody(req.body)) }, 201);
      }
      if (seg.length === 2 && method === 'GET') {
        const agent = engine.getAgent(seg[1]);
        return ok({ agent, trust: engine.getAgentTrust(seg[1]), nudges: engine.getNudges(seg[1]) });
      }
      if (seg.length === 3 && seg[2] === 'nudges' && method === 'GET') {
        return ok({ agentId: seg[1], nudges: engine.getNudges(seg[1]) });
      }
      if (seg.length === 3 && seg[2] === 'briefing' && method === 'GET') {
        return ok(engine.getAgentBriefing(seg[1]));
      }
    }

    if (seg[0] === 'leaderboard' && method === 'GET') {
      return ok({
        leaderboard: engine.getLeaderboard(query.get('communityId') || undefined, qInt(query.get('limit'))),
      });
    }

    // --- intents ------------------------------------------------------------
    if (seg[0] === 'intents') {
      if (method === 'GET' && seg.length === 1) {
        return ok({
          intents: engine.listIntents({
            kind: (query.get('kind') as any) || undefined,
            communityId: query.get('communityId') || undefined,
            agentId: query.get('agentId') || undefined,
          }),
        });
      }
      if (seg.length === 1 && method === 'POST') {
        return ok({ intent: engine.expressIntent(requireBody(req.body)) }, 201);
      }
      if (seg.length === 2 && method === 'GET') {
        return ok({ intent: engine.getIntent(seg[1]) });
      }
      if (seg.length === 3 && seg[2] === 'matches' && method === 'GET') {
        return ok(engine.findMatches(seg[1], { limit: qInt(query.get('limit')) }));
      }
    }

    // --- loans --------------------------------------------------------------
    if (seg[0] === 'loans') {
      if (seg.length === 1 && method === 'GET') {
        const agentId = query.get('agentId') || undefined;
        return ok({
          loans: engine.listLoans({
            agentId,
            status: (query.get('status') as any) || undefined,
            resourceId: query.get('resourceId') || undefined,
          }),
          // Which of these loans this agent has already vouched for, so the UI
          // can show a Vouch button once instead of failing on a repeat.
          vouchedLoanIds: agentId ? engine.vouchedLoanIds(agentId) : [],
        });
      }
      if (seg.length === 1 && method === 'POST') {
        return ok({ loan: engine.requestLoan(requireBody(req.body)) }, 201);
      }
      if (seg.length === 2 && method === 'GET') {
        return ok({ loan: engine.getLoan(seg[1]) });
      }
      if (seg.length === 3 && seg[2] === 'transition' && method === 'POST') {
        const b = requireBody(req.body);
        const loan = engine.transitionLoan({
          loanId: seg[1],
          action: b.action as LoanAction,
          actorAgentId: b.actorAgentId,
          note: b.note,
          proof: b.proof,
        });
        const trust = engine.getAgentTrust(loan.lenderAgentId);
        return ok({ loan, giverTrust: trust });
      }
    }

    // --- host an event: source matched needs + one batched green-light email --
    if (seg[0] === 'host-events' && seg.length === 1 && method === 'POST') {
      const b = requireBody(req.body);
      const eventName = String(b.eventName || '').trim().slice(0, 80);
      const ownerId = String(b.ownerId || '').trim();
      if (!eventName) throw new LoobError(400, 'invalid_event_name', 'eventName is required');
      if (!ownerId) throw new LoobError(400, 'invalid_owner', 'ownerId is required');
      if (!Array.isArray(b.needs)) throw new LoobError(400, 'invalid_needs', 'needs must be an array');

      let agent = engine.findAgentByOwner(ownerId);
      if (!agent) {
        agent = engine.registerAgent({
          ownerId,
          name: String(b.name || 'Loob host').trim() || 'Loob host',
          companionId: b.companionId || undefined,
        });
      }

      const started: {
        needId: string;
        needName: string;
        negotiation: Awaited<ReturnType<typeof startNegotiation>>['negotiation'];
      }[] = [];
      const unmatched: { needId: string; needName: string; reason: string }[] = [];
      const usedResources = new Set<string>();

      for (const raw of b.needs.slice(0, 30)) {
        const needId = String(raw?.id || '').slice(0, 60);
        const needName = String(raw?.name || raw?.id || 'Need').trim().slice(0, 80) || 'Need';
        const resourceId = raw?.resourceId ? String(raw.resourceId).trim() : '';
        if (!resourceId) {
          unmatched.push({ needId, needName, reason: 'no_listing' });
          continue;
        }
        if (usedResources.has(resourceId)) {
          unmatched.push({ needId, needName, reason: 'duplicate_listing' });
          continue;
        }
        let resource: any;
        try {
          resource = engine.getResource(resourceId);
        } catch {
          unmatched.push({ needId, needName, reason: 'listing_missing' });
          continue;
        }
        if (resource.owner?.id === agent.id) {
          unmatched.push({ needId, needName, reason: 'own_listing' });
          continue;
        }
        try {
          usedResources.add(resourceId);
          const { negotiation } = await startNegotiation({
            resourceId,
            borrowerAgentId: agent.id,
          });
          // The lender gets the usual per-deal nudge; the host gets one digest below.
          await notifyNegotiation(negotiation, 'proposed', negotiation.lenderAgentId).catch(
            () => undefined
          );
          started.push({ needId, needName, negotiation });
        } catch {
          usedResources.delete(resourceId);
          unmatched.push({ needId, needName, reason: 'negotiation_failed' });
        }
      }

      let emailed = false;
      if (started.length > 0 || unmatched.length > 0) {
        const digest = await notifyHostEventDigest({
          eventName,
          agentId: agent.id,
          proposals: started.map(({ needId, needName, negotiation }) => ({
            needId,
            needName,
            negotiation,
          })),
          unmatched: unmatched.filter((item) => item.reason === 'no_listing').map((item) => item.needName),
        }).catch(() => ({ attempted: 0, sent: 0 }));
        emailed = digest.sent > 0;
      }

      return ok(
        {
          event: {
            name: eventName,
            needs: b.needs.length,
            started: started.length,
            unmatched: unmatched.length,
          },
          agent: { id: agent.id, name: agent.name },
          proposals: started.map(({ needId, needName, negotiation }) => ({
            needId,
            needName,
            negotiationId: negotiation.id,
            resourceId: negotiation.resourceId,
            resourceTitle: negotiation.resourceTitle,
            lenderName: negotiation.lenderName,
            status: negotiation.status,
            terms: negotiation.terms,
          })),
          unmatched,
          emailed,
        },
        201
      );
    }

    // --- agent-to-agent negotiations (Ask to borrow starts a chat) -----------
    if (seg[0] === 'negotiations') {
      if (seg.length === 1 && method === 'GET') {
        return ok({
          negotiations: listNegotiations({ agentId: query.get('agentId') || undefined }),
        });
      }
      if (seg.length === 1 && method === 'POST') {
        const b = requireBody(req.body);
        const { negotiation, loan } = await startNegotiation({
          resourceId: b.resourceId,
          borrowerAgentId: b.borrowerAgentId,
        });
        // Best-effort nudge (never blocks the chat if email is unconfigured).
        await notifyNegotiation(negotiation, 'proposed').catch(() => undefined);
        return ok({ negotiation, loan }, 201);
      }
      if (seg.length === 2 && method === 'GET') {
        const negotiation = getNegotiation(seg[1]);
        let loan: any = null;
        try {
          loan = engine.getLoan(negotiation.loanId);
        } catch {
          loan = null;
        }
        return ok({ negotiation, loan });
      }
      if (seg.length === 3 && seg[2] === 'confirm' && method === 'POST') {
        const b = requireBody(req.body);
        const { negotiation, loan, awaitingAgentId } = confirmNegotiation(seg[1], b.agentId);
        if (awaitingAgentId) {
          await notifyNegotiation(negotiation, 'reminder', awaitingAgentId).catch(() => undefined);
        }
        return ok({ negotiation, loan });
      }
      if (seg.length === 3 && seg[2] === 'decline' && method === 'POST') {
        const b = requireBody(req.body);
        return ok(declineNegotiation(seg[1], b.agentId, b.note));
      }
    }

    // --- vouch --------------------------------------------------------------
    if (seg[0] === 'vouch' && seg.length === 1 && method === 'POST') {
      return ok(engine.vouch(requireBody(req.body)));
    }

    // --- headless unlock tags (QR / NFC) ------------------------------------
    if (seg[0] === 'unlocks') {
      const requireUnlockAdmin = () => {
        const key = process.env.LOOB_UNLOCK_ADMIN_KEY;
        if (key && headers['x-loob-admin-key'] !== key) {
          throw new LoobError(401, 'unauthorized', 'Minting or revoking unlocks requires header x-loob-admin-key');
        }
      };
      if (seg.length === 1 && method === 'GET') {
        return ok({
          unlocks: listUnlocks({
            kind: (query.get('kind') as any) || undefined,
            targetId: query.get('targetId') || undefined,
            status: (query.get('status') as any) || undefined,
            agentId: query.get('agentId') || undefined,
          }),
        });
      }
      if (seg.length === 1 && method === 'POST') {
        requireUnlockAdmin();
        return ok(mintUnlock(requireBody(req.body)), 201);
      }
      if (seg.length === 2 && method === 'GET') {
        return ok(previewUnlock(seg[1]));
      }
      if (seg.length === 3 && seg[2] === 'qr' && method === 'GET') {
        return ok(getUnlockQr(seg[1]));
      }
      if (seg.length === 3 && seg[2] === 'redeem' && method === 'POST') {
        const b = requireBody(req.body || {});
        return ok(redeemUnlock({ ...b, code: seg[1] }));
      }
      if (seg.length === 3 && seg[2] === 'revoke' && method === 'POST') {
        requireUnlockAdmin();
        const b = req.body || {};
        return ok(revokeUnlock(seg[1], { by: b.by, reason: b.reason }));
      }
    }

    // --- communities --------------------------------------------------------
    if (seg[0] === 'loobricates') {
      if (seg.length === 1 && method === 'GET') {
        const viewer = viewerFromHeaders(headers);
        const all = await loobricates.listLoobricates();
        const hiddenCommunityIds = new Set<string>();
        const visible: Record<string, any>[] = [];
        for (const row of all.loobricates) {
          if (canViewLoobricate(row, viewer)) {
            visible.push(viewForViewer(row, viewer));
          } else {
            const cid = row.communityId ?? row.community?.id;
            if (cid) hiddenCommunityIds.add(String(cid));
          }
        }
        const counts = engine.countResourcesByCommunity();
        return ok({
          loobricates: visible.map((l) => ({
            ...l,
            resourceCount: counts[String(l.communityId ?? l.community?.id ?? '')] || 0,
          })),
          communities: all.communities.filter(
            (c) => !hiddenCommunityIds.has(String(c.id)) && !hiddenCommunityIds.has(String((c as any).loobricateId ?? ''))
          ),
        });
      }
      if (seg.length === 1 && method === 'POST') {
        return ok(await loobricates.createLoobricate(requireBody(req.body)), 201);
      }
      if (seg.length === 2 && method === 'GET') {
        const viewer = viewerFromHeaders(headers);
        const result = await loobricates.getLoobricate(seg[1]);
        if (!canViewLoobricate(result.loobricate, viewer)) {
          throw new LoobError(404, 'loobricate_not_found', `No Loobricate "${seg[1]}" in the app store`);
        }
        return ok({ ...result, loobricate: viewForViewer(result.loobricate, viewer) });
      }
      if (seg.length === 3 && seg[2] === 'join' && method === 'POST') {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        return ok(await loobricates.joinLoobricate({ ...body, loobricateId: seg[1] }));
      }
      if (seg.length === 3 && seg[2] === 'resources' && method === 'POST') {
        const body = requireBody(req.body);
        return ok(await loobricates.addResourceToLoobricate({ ...body, loobricateId: seg[1] }), 201);
      }
    }

    if (seg[0] === 'communities') {
      if (seg.length === 1 && method === 'GET') return ok({ communities: await loobricates.listLiveCommunities() });
      if (seg.length === 1 && method === 'POST') {
        return ok({ community: engine.registerCommunity(requireBody(req.body)) }, 201);
      }
      if (seg.length === 2 && seg[1] === 'sync' && method === 'POST') {
        return ok(await engine.syncLoobricates());
      }
      if (seg.length === 3 && seg[2] === 'graph' && method === 'GET') {
        return ok(engine.getCommunityGraph(seg[1]));
      }
      if (seg.length === 3 && seg[2] === 'join' && method === 'POST') {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        return ok(await loobricates.joinLoobricate({ ...body, loobricateId: seg[1] }));
      }
      if (seg.length === 3 && seg[2] === 'resources' && method === 'POST') {
        const body = requireBody(req.body);
        return ok(await loobricates.addResourceToLoobricate({ ...body, loobricateId: seg[1] }), 201);
      }
      if (seg.length === 2 && method === 'GET') {
        return ok({ community: engine.getCommunity(seg[1]) });
      }
    }

    return { status: 404, body: { error: `No route for ${method} /api/loobrary/${seg.join('/')}`, code: 'not_found', endpoints: ENDPOINTS } };
  } catch (err: any) {
    if (err instanceof LoobError) {
      return { status: err.status, body: { error: err.message, code: err.code } };
    }
    console.error('[loobrary] unhandled error', err);
    return { status: 500, body: { error: err?.message || 'Internal error', code: 'internal' } };
  }
}

/** Test helper: drop the in-process connection (used with LOOBRARY_DB_PATH). */
export function _resetLoobraryDbForTests(pathOverride?: string): void {
  resetDb(pathOverride);
}
