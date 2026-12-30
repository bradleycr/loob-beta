/**
 * @jest-environment node
 */
// Loobrary Graph — headless unlock tags (QR / NFC).
// A tag's code is enough for any agent to preview and redeem what it unlocks.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { routeLoobrary, _resetLoobraryDbForTests } from '../http';
import { verifyLedger, listEvents } from '../db';

let tmpDir: string;
let dbPath: string;
let fileCounter = 0;

function req(method: string, url: string, body?: any, headers: Record<string, string> = {}) {
  const u = new URL(url, 'http://localhost');
  const segments = u.pathname.replace(/^\/api\/loobrary(?:\/|$)/, '').split('/').filter(Boolean);
  return routeLoobrary({
    method,
    segments,
    query: u.searchParams,
    body,
    headers,
  });
}

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loobrary-unlock-'));
  process.env.NEXT_PUBLIC_APP_URL = 'https://loob.test';
});

beforeEach(() => {
  fileCounter += 1;
  dbPath = path.join(tmpDir, `unlock-${fileCounter}.sqlite`);
  _resetLoobraryDbForTests(dbPath);
  delete process.env.LOOB_UNLOCK_ADMIN_KEY;
});

afterEach(() => {
  delete process.env.LOOB_UNLOCK_ADMIN_KEY;
  _resetLoobraryDbForTests();
});

afterAll(() => {
  _resetLoobraryDbForTests();
  delete process.env.LOOBRARY_DB_PATH;
  delete process.env.NEXT_PUBLIC_APP_URL;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function mintDaemon(targetId = 'scout', extra: Record<string, any> = {}) {
  const res = await req('POST', '/api/loobrary/unlocks', { kind: 'daemon', targetId, ...extra });
  expect(res.status).toBe(201);
  return res.body;
}

describe('minting unlocks', () => {
  it('mints a daemon unlock with a scannable URL, bare code and QR SVG', async () => {
    const body = await mintDaemon('scout', { label: 'Kreuzberg sticker' });
    expect(body.code).toMatch(/^loobu-[A-Za-z0-9_-]{22}$/);
    expect(body.unlock).toMatchObject({
      kind: 'daemon',
      targetId: 'scout',
      label: 'Kreuzberg sticker',
      status: 'active',
      maxRedemptions: null,
    });
    expect(body.target).toMatchObject({ kind: 'daemon', id: 'scout', name: 'Scout' });
    expect(body.target.icon).toBe('/creatures/pixel/scout.png');
    expect(body.urls.web).toBe(`https://loob.test/u/${body.code}`);
    expect(body.tagPayload).toBe(body.urls.web);
    expect(body.qrSvg.startsWith('<svg')).toBe(true);
    // The bare code is valid NFC payload text per NFCReader.parseTagId.
    expect(body.code).toMatch(/^[\w.-]+$/);
  });

  it('resolves a daemon by display name too', async () => {
    const body = await mintDaemon('Harmoni');
    expect(body.target.id).toBe('harmoni');
  });

  it('supports single use, capped and unlimited unlocks', async () => {
    const single = await mintDaemon('logis', { singleUse: true });
    expect(single.unlock.maxRedemptions).toBe(1);
    const capped = await mintDaemon('logis', { maxRedemptions: 3 });
    expect(capped.unlock.maxRedemptions).toBe(3);
    const open = await mintDaemon('logis');
    expect(open.unlock.maxRedemptions).toBeNull();
  });

  it('rejects bad input with actionable errors', async () => {
    const badKind = await req('POST', '/api/loobrary/unlocks', { kind: 'spaceship', targetId: 'x' });
    expect(badKind.status).toBe(400);
    expect(badKind.body.code).toBe('invalid_kind');

    const noTarget = await req('POST', '/api/loobrary/unlocks', { kind: 'daemon' });
    expect(noTarget.status).toBe(400);
    expect(noTarget.body.code).toBe('missing_target');

    const unknownDaemon = await req('POST', '/api/loobrary/unlocks', { kind: 'daemon', targetId: 'ghost' });
    expect(unknownDaemon.status).toBe(404);
    expect(unknownDaemon.body.code).toBe('unknown_daemon');
    expect(unknownDaemon.body.error).toContain('scout');

    const unknownPlace = await req('POST', '/api/loobrary/unlocks', { kind: 'loobricate', targetId: 'com_nope' });
    expect(unknownPlace.status).toBe(404);
    expect(unknownPlace.body.code).toBe('unknown_loobricate');

    const pastDate = await req('POST', '/api/loobrary/unlocks', {
      kind: 'daemon',
      targetId: 'scout',
      expiresAt: '2020-01-01T00:00:00Z',
    });
    expect(pastDate.status).toBe(400);
    expect(pastDate.body.code).toBe('invalid_expires_at');

    const badCap = await req('POST', '/api/loobrary/unlocks', {
      kind: 'daemon',
      targetId: 'scout',
      maxRedemptions: 0,
    });
    expect(badCap.status).toBe(400);
    expect(badCap.body.code).toBe('invalid_max_redemptions');
  });

  it('gates mint and revoke behind x-loob-admin-key when LOOB_UNLOCK_ADMIN_KEY is set', async () => {
    process.env.LOOB_UNLOCK_ADMIN_KEY = 'test-admin-key';
    const denied = await req('POST', '/api/loobrary/unlocks', { kind: 'daemon', targetId: 'scout' });
    expect(denied.status).toBe(401);
    expect(denied.body.code).toBe('unauthorized');

    const allowed = await req(
      'POST',
      '/api/loobrary/unlocks',
      { kind: 'daemon', targetId: 'scout' },
      { 'x-loob-admin-key': 'test-admin-key' }
    );
    expect(allowed.status).toBe(201);
    const code = allowed.body.code;

    const revokeDenied = await req('POST', `/api/loobrary/unlocks/${code}/revoke`, {});
    expect(revokeDenied.status).toBe(401);
    const revokeOk = await req(
      'POST',
      `/api/loobrary/unlocks/${code}/revoke`,
      { by: 'bradley', reason: 'test' },
      { 'x-loob-admin-key': 'test-admin-key' }
    );
    expect(revokeOk.status).toBe(200);
    expect(revokeOk.body.unlock.status).toBe('revoked');
  });
});

describe('previewing and QR', () => {
  it('previews by code, and by the scanned URL or bare NFC payload', async () => {
    const { code, urls } = await mintDaemon('nexus', { note: 'bench in Görlitzer Park' });
    for (const form of [code, urls.web, urls.deepLink]) {
      const res = await req('GET', `/api/loobrary/unlocks/${encodeURIComponent(form)}`);
      expect(res.status).toBe(200);
      expect(res.body.unlock.code).toBe(code);
      expect(res.body.unlock.note).toBe('bench in Görlitzer Park');
      expect(res.body.unlock.status).toBe('active');
      expect(res.body.canRedeem).toBe(true);
      expect(res.body.target.name).toBe('Nexus');
      expect(res.body.hint).toContain(`/api/loobrary/unlocks/${code}/redeem`);
      expect(res.body.urls.api).toContain(`/api/loobrary/unlocks/${code}`);
    }
  });

  it('returns a QR SVG that encodes the unlock URL', async () => {
    const { code, urls } = await mintDaemon('ash');
    const res = await req('GET', `/api/loobrary/unlocks/${code}/qr`);
    expect(res.status).toBe(200);
    expect(res.body.payload).toBe(urls.web);
    expect(res.body.bareCode).toBe(code);
    expect(res.body.svg).toContain('<svg');
  });

  it('404s unknown codes', async () => {
    const res = await req('GET', '/api/loobrary/unlocks/loobu-doesnotexist');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('unlock_not_found');
  });

  it('reports expired unlocks as not redeemable', async () => {
    const soon = new Date(Date.now() + 40).toISOString();
    const { code } = await mintDaemon('scout', { expiresAt: soon });
    await new Promise((r) => setTimeout(r, 70));
    const preview = await req('GET', `/api/loobrary/unlocks/${code}`);
    expect(preview.body.unlock.status).toBe('expired');
    expect(preview.body.canRedeem).toBe(false);
    const redeem = await req('POST', `/api/loobrary/unlocks/${code}/redeem`, { ownerId: 'u1', name: 'Scout' });
    expect(redeem.status).toBe(410);
    expect(redeem.body.code).toBe('unlock_expired');
  });
});

describe('redeeming unlocks headlessly', () => {
  it('adds a daemon to a new agent created from ownerId + name', async () => {
    const { code } = await mintDaemon('scout');
    const res = await req('POST', `/api/loobrary/unlocks/${code}/redeem`, {
      ownerId: 'agent:claude',
      name: 'Scout of Claude',
      via: 'nfc',
    });
    expect(res.status).toBe(200);
    expect(res.body.alreadyRedeemed).toBe(false);
    expect(res.body.agentCreated).toBe(true);
    expect(res.body.agent.companionId).toBe('scout');
    expect(res.body.target.id).toBe('scout');
    expect(res.body.unlock.redemptions).toHaveLength(1);
    expect(res.body.unlock.redemptions[0]).toMatchObject({ via: 'nfc', ownerId: 'agent:claude' });

    // Linked in the graph so walks and briefings see it.
    const agent = await req('GET', `/api/loobrary/agents/${res.body.agent.id}`);
    expect(agent.body.agent.companionId).toBe('scout');
    const graph = await req('GET', '/api/loobrary/communities');
    expect(graph.status).toBe(200);
  });

  it('is idempotent for the same agent and honours single use for others', async () => {
    const { code } = await mintDaemon('civis', { singleUse: true });
    const first = await req('POST', `/api/loobrary/unlocks/${code}/redeem`, { ownerId: 'o1', name: 'A' });
    expect(first.status).toBe(200);
    const again = await req('POST', `/api/loobrary/unlocks/${code}/redeem`, {
      agentId: first.body.agent.id,
    });
    expect(again.status).toBe(200);
    expect(again.body.alreadyRedeemed).toBe(true);
    expect(again.body.unlock.redemptions).toHaveLength(1);

    const other = await req('POST', `/api/loobrary/unlocks/${code}/redeem`, { ownerId: 'o2', name: 'B' });
    expect(other.status).toBe(409);
    expect(other.body.code).toBe('already_redeemed');
    expect(other.body.error).toMatch(/already been redeemed/i);

    const preview = await req('GET', `/api/loobrary/unlocks/${code}`);
    expect(preview.body.unlock.status).toBe('redeemed');
    expect(preview.body.canRedeem).toBe(false);
  });

  it('reuses the existing agent for an ownerId and requires a name when none exists', async () => {
    const reg = await req('POST', '/api/loobrary/agents', { ownerId: 'bradley', name: 'Loob' });
    expect(reg.status).toBe(201);
    const { code } = await mintDaemon('harmoni');
    const named = await req('POST', `/api/loobrary/unlocks/${code}/redeem`, { ownerId: 'bradley' });
    expect(named.status).toBe(200);
    expect(named.body.agent.id).toBe(reg.body.agent.id);
    expect(named.body.agentCreated).toBe(false);

    const { code: code2 } = await mintDaemon('logis');
    const noName = await req('POST', `/api/loobrary/unlocks/${code2}/redeem`, { ownerId: 'stranger' });
    expect(noName.status).toBe(400);
    expect(noName.body.code).toBe('missing_name');

    const noIdentity = await req('POST', `/api/loobrary/unlocks/${code2}/redeem`, {});
    expect(noIdentity.status).toBe(400);
    expect(noIdentity.body.code).toBe('missing_identity');
  });

  it('allows several different agents on an unlimited tag', async () => {
    const { code } = await mintDaemon('ash');
    for (const n of ['one', 'two', 'three']) {
      const r = await req('POST', `/api/loobrary/unlocks/${code}/redeem`, { ownerId: n, name: n });
      expect(r.status).toBe(200);
    }
    const preview = await req('GET', `/api/loobrary/unlocks/${code}`);
    expect(preview.body.unlock.redemptionCount).toBe(3);
    expect(preview.body.unlock.remaining).toBeNull();
    expect(preview.body.unlock.status).toBe('active');
  });

  it('joins an agent to a loobricate (community) unlock', async () => {
    const com = await req('POST', '/api/loobrary/communities', {
      name: 'Kottbusser Commons',
      description: 'Neighbours sharing tools',
    });
    expect(com.status).toBe(201);
    const communityId = com.body.community.id;

    const minted = await req('POST', '/api/loobrary/unlocks', {
      kind: 'loobricate',
      targetId: communityId,
      label: 'Sticker by the door',
    });
    expect(minted.status).toBe(201);
    expect(minted.body.target.name).toBe('Kottbusser Commons');

    const reg = await req('POST', '/api/loobrary/agents', { ownerId: 'loner', name: 'Loner Loob' });
    const agentId = reg.body.agent.id;
    expect(reg.body.agent.communityId).toBeUndefined();

    const redeem = await req('POST', `/api/loobrary/unlocks/${minted.body.code}/redeem`, {
      agentId,
      via: 'qr',
    });
    expect(redeem.status).toBe(200);
    expect(redeem.body.agent.communityId).toBe(communityId);

    const agents = await req('GET', `/api/loobrary/agents?communityId=${communityId}`);
    expect(agents.body.agents.map((a: any) => a.id)).toContain(agentId);

    const preview = await req('GET', `/api/loobrary/unlocks/${minted.body.code}`);
    expect(preview.body.hint).toContain('join Kottbusser Commons');
  });

  it('rejects redeeming a revoked unlock', async () => {
    const { code } = await mintDaemon('scout');
    const revoked = await req('POST', `/api/loobrary/unlocks/${code}/revoke`, { by: 'bradley' });
    expect(revoked.status).toBe(200);
    expect(revoked.body.unlock.status).toBe('revoked');
    expect(revoked.body.unlock.revokedBy).toBe('bradley');

    const redeem = await req('POST', `/api/loobrary/unlocks/${code}/redeem`, { ownerId: 'o', name: 'N' });
    expect(redeem.status).toBe(409);
    expect(redeem.body.code).toBe('unlock_revoked');
  });
});

describe('listing and ledger', () => {
  it('lists unlocks by kind, target, status and agent', async () => {
    const a = await mintDaemon('scout');
    const b = await mintDaemon('nexus', { singleUse: true });
    await req('POST', `/api/loobrary/unlocks/${a.code}/redeem`, { ownerId: 'x', name: 'X' });
    const r = await req('POST', `/api/loobrary/unlocks/${b.code}/redeem`, { ownerId: 'y', name: 'Y' });

    const all = await req('GET', '/api/loobrary/unlocks');
    expect(all.body.unlocks).toHaveLength(2);
    const scouted = await req('GET', '/api/loobrary/unlocks?targetId=scout');
    expect(scouted.body.unlocks.map((u: any) => u.code)).toEqual([a.code]);
    const redeemed = await req('GET', '/api/loobrary/unlocks?status=redeemed');
    expect(redeemed.body.unlocks.map((u: any) => u.code)).toEqual([b.code]);
    const byAgent = await req('GET', `/api/loobrary/unlocks?agentId=${r.body.agent.id}`);
    expect(byAgent.body.unlocks.map((u: any) => u.code)).toEqual([b.code]);

    // list items use the same derived view as preview/redeem: status, count, remaining
    const usedUp = redeemed.body.unlocks[0];
    expect(usedUp).toMatchObject({ status: 'redeemed', redemptionCount: 1, remaining: 0, maxRedemptions: 1 });
    expect(all.body.unlocks.find((u: any) => u.code === a.code)).toMatchObject({
      status: 'active',
      redemptionCount: 1,
      remaining: null,
    });
  });

  it('writes minted/redeemed/revoked events to the hash-chained ledger', async () => {
    const { code } = await mintDaemon('scout', { createdBy: 'bradley' });
    await req('POST', `/api/loobrary/unlocks/${code}/redeem`, { ownerId: 'o', name: 'N', via: 'qr' });
    await req('POST', `/api/loobrary/unlocks/${code}/revoke`, { by: 'bradley', reason: 'done' });

    const types = listEvents({}).map((e) => e.type);
    expect(types).toContain('unlock.minted');
    expect(types).toContain('unlock.redeemed');
    expect(types).toContain('unlock.revoked');

    const redeemedEvent = listEvents({ types: ['unlock.redeemed'] as any })[0];
    expect(redeemedEvent.data).toMatchObject({ code, kind: 'daemon', targetId: 'scout', via: 'qr' });

    const ledger = verifyLedger();
    expect(ledger.ok).toBe(true);
  });

  it('advertises the unlock endpoints from the API root and its 404 help', async () => {
    const root = await req('GET', '/api/loobrary');
    expect(root.body.unlockDocs).toBe('docs/headless-unlock.md');
    expect(root.body.endpoints.some((e: string) => e.includes('POST /api/loobrary/unlocks'))).toBe(true);
    const miss = await req('GET', '/api/loobrary/nope');
    expect(miss.status).toBe(404);
    expect(miss.body.endpoints.some((e: string) => e.includes('unlocks/:code/redeem'))).toBe(true);
  });
});
