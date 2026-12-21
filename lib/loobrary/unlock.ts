// Loobrary Graph — headless unlock tags (QR / NFC)
//
// A "Loob unlock" is a small, unguessable code that a QR sticker or NFC tag
// carries. Scanning it does not need the Loob UI: any agent can preview the
// tag (GET /api/loobrary/unlocks/:code) and redeem it (POST .../redeem) over
// plain HTTP or through the MCP server, which adds the daemon (companion) or
// joins the agent to the loobricate (community) in the graph.
//
// Two target kinds:
//   daemon      — a companion creature from lib/companions.ts (id e.g. "scout")
//   loobricate  — a community node in the Loobrary graph (id "com_…")
//
// Codes look like "loobu-<22 base64url chars>" which is also accepted as the
// bare payload of an NFC tag and as the last path segment of
// https://<app>/u/<code>, so the existing reader in components/NFCReader.tsx
// and any third-party scanner can both parse it.

import crypto from 'node:crypto';
import qrcode from 'qrcode-generator';
import { CREATURES, baseLoobCompanion, type CompanionData } from '../companions';
import { addEdge, appendEvent, getNode, listNodes, putNode } from './db';
import * as engine from './engine';
import { LoobError, type Community } from './types';

export type UnlockKind = 'daemon' | 'loobricate';
export type UnlockStatus = 'active' | 'redeemed' | 'revoked' | 'expired';

export interface UnlockRedemption {
  at: string;
  agentId?: string;
  ownerId?: string;
  via?: string;
  note?: string;
}

export interface UnlockTag {
  id: string;
  code: string;
  kind: UnlockKind;
  targetId: string;
  label?: string;
  note?: string;
  createdAt: string;
  createdBy?: string;
  /** active | redeemed | revoked | expired is derived on read. */
  status: 'active' | 'revoked';
  /** null = unlimited scans (e.g. a poster on a community noticeboard). */
  maxRedemptions: number | null;
  expiresAt: string | null;
  redemptions: UnlockRedemption[];
  revokedAt?: string;
  revokedBy?: string;
}

export interface UnlockTarget {
  kind: UnlockKind;
  id: string;
  name: string;
  description?: string;
  icon?: string;
  role?: string;
  accent?: string;
  unlockHint?: string;
  location?: { lat: number; lng: number; label?: string };
}

export interface UnlockPreview {
  unlock: {
    code: string;
    kind: UnlockKind;
    targetId: string;
    label?: string;
    note?: string;
    status: UnlockStatus;
    createdAt: string;
    expiresAt: string | null;
    maxRedemptions: number | null;
    redemptionCount: number;
    remaining: number | null;
  };
  target: UnlockTarget;
  canRedeem: boolean;
  /** Machine-readable next step for an agent that only has the code. */
  hint: string;
  urls: { web: string; api: string; qr: string; deepLink: string };
}

const PREFIX = 'unlock';
const CODE_PREFIX = 'loobu-';

function nowIso(): string {
  return new Date().toISOString();
}

function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'https://loob-beta.vercel.app').replace(/\/+$/, '');
}

function daemonRoster(): CompanionData[] {
  return [baseLoobCompanion, ...CREATURES];
}

function findDaemon(id: string): CompanionData | null {
  const want = (id || '').trim().toLowerCase();
  if (!want) return null;
  return (
    daemonRoster().find((c) => c.id.toLowerCase() === want || c.name.toLowerCase() === want) || null
  );
}

function findCommunity(id: string): Community | null {
  const want = (id || '').trim();
  if (!want) return null;
  try {
    return engine.getCommunity(want);
  } catch {
    // Allow minting/redeeming by the app-side loobricate id too.
    const byLoobricate = listNodes<Community>('community').find(
      (n) => n.data.loobricateId === want
    );
    return byLoobricate ? byLoobricate.data : null;
  }
}

/** Resolve a target for minting. Throws a LoobError with the valid ids on a miss. */
function requireTarget(kind: UnlockKind, targetId: string): UnlockTarget {
  if (kind === 'daemon') {
    const c = findDaemon(targetId);
    if (!c) {
      throw new LoobError(
        404,
        'unknown_daemon',
        `No daemon "${targetId}". Known daemons: ${daemonRoster()
          .map((x) => x.id)
          .join(', ')}`
      );
    }
    return {
      kind,
      id: c.id,
      name: c.name,
      description: c.description,
      role: c.role,
      icon: c.icon,
      accent: c.accent,
      unlockHint: c.unlockHint,
    };
  }
  if (kind === 'loobricate') {
    const community = findCommunity(targetId);
    if (!community) {
      throw new LoobError(
        404,
        'unknown_loobricate',
        `No loobricate/community "${targetId}". List them with GET /api/loobrary/communities.`
      );
    }
    return {
      kind,
      id: community.id,
      name: community.name,
      description: community.description,
      location:
        typeof community.location?.lat === 'number' && typeof community.location?.lng === 'number'
          ? {
              lat: community.location.lat,
              lng: community.location.lng,
              ...(community.location.label ? { label: community.location.label } : {}),
            }
          : undefined,
    };
  }
  throw new LoobError(400, 'invalid_kind', 'kind must be "daemon" or "loobricate"');
}

function nodeId(code: string): string {
  return `${PREFIX}:${code}`;
}

function parseTag(codeOrPayload: string): string {
  // Accept a bare code, a pasted URL (.../u/<code>), or JSON with an "id"/"code".
  let raw = String(codeOrPayload || '').trim();
  if (!raw) return '';
  if (/%[0-9a-f]{2}/i.test(raw)) {
    try {
      raw = decodeURIComponent(raw);
    } catch {
      /* keep as-is */
    }
  }
  if (raw.startsWith('{')) {
    try {
      const j = JSON.parse(raw);
      raw = String(j.code || j.id || j.unlock || j.tagId || raw);
    } catch {
      /* fall through to other forms */
    }
  }
  if (/^loob:\/\//i.test(raw) || /^https?:\/\//i.test(raw)) {
    const tail = raw.replace(/[?#].*$/, '').split('/').filter(Boolean).pop() || '';
    raw = tail;
  }
  return raw.trim();
}

function loadTag(codeOrPayload: string): { tag: UnlockTag; nodeId: string } {
  const code = parseTag(codeOrPayload);
  if (!code) throw new LoobError(400, 'missing_code', 'An unlock code is required');
  const n = getNode<UnlockTag>(nodeId(code));
  if (!n || n.kind !== 'unlock') {
    throw new LoobError(404, 'unlock_not_found', `No unlock for code "${code}"`);
  }
  return { tag: n.data, nodeId: n.id };
}

export function unlockStatus(tag: UnlockTag, at: Date = new Date()): UnlockStatus {
  if (tag.status === 'revoked') return 'revoked';
  if (tag.expiresAt && new Date(tag.expiresAt).getTime() < at.getTime()) return 'expired';
  if (tag.maxRedemptions !== null && (tag.redemptions?.length || 0) >= tag.maxRedemptions) {
    return 'redeemed';
  }
  return 'active';
}

function newCode(): string {
  for (let i = 0; i < 5; i++) {
    const code = CODE_PREFIX + crypto.randomBytes(16).toString('base64url');
    if (!getNode<UnlockTag>(nodeId(code))) return code;
  }
  throw new LoobError(500, 'code_generation_failed', 'Could not allocate a unique unlock code');
}

function renderQr(text: string, cellSize = 8): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize, margin: 4, scalable: true });
}

function urlsFor(code: string) {
  const base = appBaseUrl();
  return {
    web: `${base}/u/${code}`,
    api: `${base}/api/loobrary/unlocks/${code}`,
    qr: `${base}/api/loobrary/unlocks/${code}/qr`,
    deepLink: `loob://u/${code}`,
  };
}

// ---------------------------------------------------------------------------
// Mint / list / preview
// ---------------------------------------------------------------------------

export interface MintUnlockInput {
  kind: UnlockKind | string;
  targetId: string;
  label?: string;
  note?: string;
  createdBy?: string;
  /** null/undefined = unlimited scans; omit for community posters. */
  maxRedemptions?: number | null;
  singleUse?: boolean;
  expiresAt?: string | null;
}

export function mintUnlock(input: MintUnlockInput) {
  const kind = String(input?.kind || '').trim() as UnlockKind;
  if (kind !== 'daemon' && kind !== 'loobricate') {
    throw new LoobError(400, 'invalid_kind', 'kind must be "daemon" or "loobricate"');
  }
  if (!input?.targetId || !String(input.targetId).trim()) {
    throw new LoobError(400, 'missing_target', 'targetId is required');
  }
  const target = requireTarget(kind, String(input.targetId));

  let maxRedemptions: number | null = null;
  if (input.singleUse) maxRedemptions = 1;
  if (input.maxRedemptions !== undefined && input.maxRedemptions !== null) {
    const n = Number(input.maxRedemptions);
    if (!Number.isFinite(n) || n < 1) {
      throw new LoobError(400, 'invalid_max_redemptions', 'maxRedemptions must be a number >= 1');
    }
    maxRedemptions = Math.floor(n);
  }

  let expiresAt: string | null = null;
  if (input.expiresAt) {
    const t = new Date(input.expiresAt);
    if (Number.isNaN(t.getTime())) {
      throw new LoobError(400, 'invalid_expires_at', 'expiresAt must be an ISO date');
    }
    if (t.getTime() <= Date.now()) {
      throw new LoobError(400, 'invalid_expires_at', 'expiresAt must be in the future');
    }
    expiresAt = t.toISOString();
  }

  const code = newCode();
  const tag: UnlockTag = {
    id: 'unl_' + crypto.randomBytes(6).toString('hex'),
    code,
    kind,
    targetId: target.id,
    label: input.label?.trim() || undefined,
    note: input.note?.trim() || undefined,
    createdAt: nowIso(),
    createdBy: input.createdBy?.trim() || undefined,
    status: 'active',
    maxRedemptions,
    expiresAt,
    redemptions: [],
  };
  putNode(nodeId(code), 'unlock', tag.label || `${target.kind}:${target.id}`, tag);
  appendEvent('unlock.minted', tag.createdBy || null, {
    unlockId: tag.id,
    code: tag.code,
    kind: tag.kind,
    targetId: tag.targetId,
    label: tag.label,
    maxRedemptions: tag.maxRedemptions,
    expiresAt: tag.expiresAt,
  });

  const url = `${appBaseUrl()}/u/${code}`;
  return {
    unlock: view(tag),
    target,
    status: unlockStatus(tag) as UnlockStatus,
    urls: urlsFor(code),
    /** What to write onto the NFC tag or encode in the QR (the URL is friendlier for phone cameras). */
    tagPayload: url,
    code,
    qrSvg: renderQr(url),
  };
}

export function listUnlocks(
  q: { kind?: UnlockKind; targetId?: string; status?: UnlockStatus; agentId?: string } = {}
) {
  return listNodes<UnlockTag>('unlock')
    .map((n) => n.data)
    .filter((t) => {
      if (q.kind && t.kind !== q.kind) return false;
      if (q.targetId && t.targetId !== q.targetId) return false;
      if (q.status && unlockStatus(t) !== q.status) return false;
      if (q.agentId && !(t.redemptions || []).some((r) => r.agentId === q.agentId)) return false;
      return true;
    })
    .map((t) => view(t));
}

/** One consistent shape for an unlock tag wherever it is returned (preview, redeem, revoke). */
function view(tag: UnlockTag) {
  const used = tag.redemptions?.length || 0;
  return {
    id: tag.id,
    code: tag.code,
    kind: tag.kind,
    targetId: tag.targetId,
    label: tag.label,
    note: tag.note,
    status: unlockStatus(tag),
    createdAt: tag.createdAt,
    createdBy: tag.createdBy,
    expiresAt: tag.expiresAt,
    maxRedemptions: tag.maxRedemptions,
    redemptionCount: used,
    remaining: tag.maxRedemptions === null ? null : Math.max(0, tag.maxRedemptions - used),
    redemptions: tag.redemptions || [],
    revokedAt: tag.revokedAt,
    revokedBy: tag.revokedBy,
  };
}

export function previewUnlock(codeOrPayload: string): UnlockPreview {
  const { tag } = loadTag(codeOrPayload);
  const target = requireTarget(tag.kind, tag.targetId);
  const status = unlockStatus(tag);
  const used = tag.redemptions?.length || 0;
  const remaining = tag.maxRedemptions === null ? null : Math.max(0, tag.maxRedemptions - used);
  const canRedeem = status === 'active';
  const hint = canRedeem
    ? tag.kind === 'daemon'
      ? `Redeem with POST /api/loobrary/unlocks/${tag.code}/redeem {"ownerId":"<you>","name":"<agent name>"} to add ${target.name} to your agent.`
      : `Redeem with POST /api/loobrary/unlocks/${tag.code}/redeem {"agentId":"<agt_…>"} (or {"ownerId":"<you>","name":"<agent name>"}) to join ${target.name}.`
    : status === 'redeemed'
      ? 'This unlock has been fully redeemed.'
      : status === 'revoked'
        ? 'This unlock was revoked by its creator.'
        : 'This unlock has expired.';
  return {
    unlock: view(tag),
    target,
    canRedeem,
    hint,
    urls: urlsFor(tag.code),
  };
}

export function getUnlockQr(codeOrPayload: string) {
  const { tag } = loadTag(codeOrPayload);
  const payload = urlsFor(tag.code).web;
  return {
    code: tag.code,
    payload,
    deepLink: urlsFor(tag.code).deepLink,
    /** Bare code — accepted as an NFC NDEF text record and by parseTag in NFCReader. */
    bareCode: tag.code,
    svg: renderQr(payload),
  };
}

// ---------------------------------------------------------------------------
// Redeem / revoke
// ---------------------------------------------------------------------------

export interface RedeemUnlockInput {
  code: string;
  /** Existing graph agent. Preferred — keeps trust and history attached. */
  agentId?: string;
  /** Or an owner id: an existing agent for that owner is reused, otherwise `name` is required. */
  ownerId?: string;
  name?: string;
  /** How the code arrived: "qr" | "nfc" | "link" | "agent" … (free-form, for the ledger). */
  via?: string;
  note?: string;
}

function resolveOrCreateAgent(input: RedeemUnlockInput) {
  const agentId = input.agentId?.trim();
  if (agentId) {
    const agent = engine.getAgent(agentId); // 404 if unknown
    return { agent, created: false };
  }
  const ownerId = input.ownerId?.trim();
  if (!ownerId) {
    throw new LoobError(
      400,
      'missing_identity',
      'Provide agentId, or ownerId (plus name if this owner has no agent yet)'
    );
  }
  const existing = engine.findAgentByOwner(ownerId);
  if (existing) return { agent: existing, created: false };
  const name = input.name?.trim();
  if (!name) {
    throw new LoobError(
      400,
      'missing_name',
      `No agent exists for ownerId "${ownerId}" yet — pass name to create one`
    );
  }
  return { agent: engine.registerAgent({ ownerId, name }), created: true };
}

export function redeemUnlock(input: RedeemUnlockInput) {
  if (!input || typeof input !== 'object') {
    throw new LoobError(400, 'invalid_body', 'JSON object body required');
  }
  const { tag } = loadTag(input.code);
  const target = requireTarget(tag.kind, tag.targetId);
  const status = unlockStatus(tag);

  if (status === 'revoked') throw new LoobError(409, 'unlock_revoked', 'This unlock was revoked');
  if (status === 'expired') throw new LoobError(410, 'unlock_expired', 'This unlock has expired');

  const { agent, created } = resolveOrCreateAgent(input);

  // Idempotent: the same agent scanning the same tag again is not an error
  // and does not consume another redemption.
  const prior = (tag.redemptions || []).find((r) => r.agentId === agent.id);
  if (prior) {
    return {
      alreadyRedeemed: true,
      unlock: view(tag),
      target,
      agent,
      agentCreated: created,
    };
  }

  if (status === 'redeemed') {
    throw new LoobError(409, 'already_redeemed', 'This unlock has already been redeemed');
  }

  let updatedAgent = agent;
  if (tag.kind === 'daemon') {
    // Each companion has a node so the agent→companion edge resolves in graph walks.
    putNode(target.id, 'daemon', target.name, target);
    updatedAgent = engine.registerAgent({
      id: agent.id,
      ownerId: agent.ownerId,
      name: agent.name,
      kind: agent.kind,
      companionId: target.id,
    });
    addEdge(agent.id, target.id, 'HAS_COMPANION');
  } else {
    updatedAgent = engine.registerAgent({
      id: agent.id,
      ownerId: agent.ownerId,
      name: agent.name,
      kind: agent.kind,
      communityId: target.id,
    });
  }
  appendEvent('unlock.redeemed', agent.id, {
    unlockId: tag.id,
    code: tag.code,
    kind: tag.kind,
    targetId: tag.targetId,
    ownerId: agent.ownerId,
    via: input.via || 'api',
  });

  const redemption: UnlockRedemption = {
    at: nowIso(),
    agentId: agent.id,
    ownerId: agent.ownerId,
    via: input.via || 'api',
    note: input.note,
  };
  const nextTag: UnlockTag = { ...tag, redemptions: [...(tag.redemptions || []), redemption] };
  putNode(nodeId(tag.code), 'unlock', nextTag.label || `${target.kind}:${target.id}`, nextTag);

  return {
    alreadyRedeemed: false,
    unlock: view(nextTag),
    target,
    agent: updatedAgent,
    agentCreated: created,
  };
}

export function revokeUnlock(codeOrPayload: string, opts: { by?: string; reason?: string } = {}) {
  const { tag, nodeId: nid } = loadTag(codeOrPayload);
  if (tag.status === 'revoked') return { unlock: view(tag), alreadyRevoked: true };
  const nextTag: UnlockTag = {
    ...tag,
    status: 'revoked',
    revokedAt: nowIso(),
    revokedBy: opts.by?.trim() || undefined,
  };
  putNode(nid, 'unlock', nextTag.label || `${nextTag.kind}:${nextTag.targetId}`, nextTag);
  appendEvent('unlock.revoked', opts.by || null, {
    unlockId: tag.id,
    code: tag.code,
    kind: tag.kind,
    targetId: tag.targetId,
    reason: opts.reason,
  });
  return { unlock: view(nextTag), alreadyRevoked: false };
}
