// Loobrary graph storage — persistence across reopen and ledger tamper detection.
// Uses a fresh temporary SQLite file per test.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _resetLoobraryDbForTests } from '../http';
import * as engine from '../engine';
import {
  getDb,
  getNode,
  listEvents,
  verifyLedger,
  eventCount,
  neighbors,
  edgesFor,
  countNodes,
} from '../db';

let tmpDir: string;
let dbPath: string;
let fileCounter = 0;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loobrary-persist-'));
});

beforeEach(() => {
  fileCounter += 1;
  dbPath = path.join(tmpDir, `persist-${fileCounter}.sqlite`);
  _resetLoobraryDbForTests(dbPath);
});

afterEach(() => {
  _resetLoobraryDbForTests();
});

afterAll(() => {
  _resetLoobraryDbForTests();
  delete process.env.LOOBRARY_DB_PATH;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('SQLite persistence', () => {
  it('writes nodes, edges and a valid hash-chained ledger, and sees them again after reopening the same file', () => {
    const community = engine.registerCommunity({ id: 'com_test', name: 'Test Commons' });
    const lender = engine.registerAgent({
      id: 'agt_lender',
      ownerId: 'owner-lender',
      name: 'Lender',
      communityId: community.id,
    });
    const borrower = engine.registerAgent({
      id: 'agt_borrower',
      ownerId: 'owner-borrower',
      name: 'Borrower',
      communityId: community.id,
    });
    const resource = engine.offerResource({
      agentId: lender.id,
      kind: 'skill',
      title: 'Bike Repair',
      description: 'Fix a flat',
      tags: ['bikes', 'repair'],
      communityId: community.id,
    });
    const intent = engine.expressIntent({
      agentId: borrower.id,
      kind: 'need',
      text: 'Need help fixing my bike chain',
      tags: ['bikes'],
    });
    const loan = engine.requestLoan({ resourceId: resource.id, borrowerAgentId: borrower.id });
    engine.transitionLoan({ loanId: loan.id, action: 'accept', actorAgentId: lender.id });
    engine.transitionLoan({
      loanId: loan.id,
      action: 'handover',
      actorAgentId: lender.id,
      proof: { method: 'nfc', tagId: 'tag-123' },
    });

    const beforeStats = engine.stats();
    const beforeEvents = listEvents();
    const beforeHead = verifyLedger().head;

    expect(beforeStats.nodes).toEqual({
      agents: 2,
      communities: 1,
      resources: 1,
      intents: 1,
      loans: 1,
      negotiations: 0,
    });
    expect(beforeEvents.length).toBeGreaterThanOrEqual(7); // community, 2 agents, resource, intent, request, accept, handover
    expect(verifyLedger()).toMatchObject({ ok: true, count: beforeEvents.length, head: beforeHead });

    // Node and edge helpers work before closing.
    expect(getNode('com_test')?.data.name).toBe('Test Commons');
    expect(edgesFor('agt_lender').some((e) => e.rel === 'OWNS' && e.dst === resource.id)).toBe(true);
    expect(edgesFor(loan.id).map((e) => e.rel)).toEqual(
      expect.arrayContaining(['FOR_RESOURCE', 'REQUESTS', 'LENDS'])
    );
    expect(neighbors('agt_lender', 'OWNS').map((n) => n.id)).toEqual([resource.id]);

    // Simulate process restart: drop the in-process handle, keep LOOBRARY_DB_PATH,
    // and let the next call lazily reopen the same SQLite file.
    _resetLoobraryDbForTests();
    expect(fs.existsSync(dbPath)).toBe(true);

    const afterStats = engine.stats();
    expect(afterStats).toEqual(beforeStats);
    expect(afterStats.nodes).toEqual({
      agents: 2,
      communities: 1,
      resources: 1,
      intents: 1,
      loans: 1,
      negotiations: 0,
    });
    expect(eventCount()).toBe(beforeEvents.length);

    const afterEvents = listEvents();
    expect(afterEvents.map((e) => [e.seq, e.type, e.data])).toEqual(
      beforeEvents.map((e) => [e.seq, e.type, e.data])
    );

    const ledger = verifyLedger();
    expect(ledger).toMatchObject({ ok: true, count: beforeEvents.length, head: beforeHead });

    // Recompute the hash chain links explicitly: genesis -> first -> ... -> head.
    let prev = 'genesis';
    for (const e of afterEvents) {
      expect(e.prevHash).toBe(prev);
      prev = e.hash;
    }
    expect(prev).toBe(beforeHead);

    // Nodes and edges survive the reopen.
    expect(getNode('com_test')).toMatchObject({
      id: 'com_test',
      kind: 'community',
      data: { id: 'com_test', name: 'Test Commons' },
    });
    expect(engine.getAgent('agt_lender')).toMatchObject({ id: 'agt_lender', ownerId: 'owner-lender' });
    expect(engine.listAgents('com_test').map((a) => a.id).sort()).toEqual(['agt_borrower', 'agt_lender']);
    expect(engine.getResource(resource.id)).toMatchObject({
      id: resource.id,
      title: 'Bike Repair',
      ownerAgentId: lender.id,
    });
    expect(engine.getIntent(intent.id)).toMatchObject({ id: intent.id, kind: 'need' });

    expect(neighbors('agt_lender', 'OWNS').map((n) => n.id)).toEqual([resource.id]);
    expect(neighbors(community.id, 'MEMBER_OF', 'in').map((n) => n.id).sort()).toEqual([
      'agt_borrower',
      'agt_lender',
    ]);
    expect(edgesFor(loan.id).map((e) => e.rel)).toEqual(
      expect.arrayContaining(['FOR_RESOURCE', 'REQUESTS', 'LENDS'])
    );
    const tagNodes = neighbors(resource.id, 'HAS_TAG').map((n) => n.id);
    expect(tagNodes).toEqual(expect.arrayContaining(['tag:bikes', 'tag:repair', 'tag:skill']));

    const loanAfter = engine.getLoan(loan.id);
    expect(loanAfter).toMatchObject({
      status: 'active',
      proof: { method: 'nfc', tagId: 'tag-123' },
    });
    expect(loanAfter.timeline.map((t) => t.action)).toEqual(['request', 'accept', 'handover']);
  });

  it('detects a tampered ledger event and reports its sequence number', () => {
    engine.registerAgent({ ownerId: 'owner-a', name: 'Alice' });
    engine.registerAgent({ ownerId: 'owner-b', name: 'Bob' });
    const events = listEvents();
    expect(events.length).toBe(2);
    expect(verifyLedger()).toMatchObject({ ok: true, count: 2 });

    // Tamper directly with the first persisted event's payload, bypassing appendEvent.
    const targetSeq = events[0].seq;
    getDb()
      .prepare('UPDATE events SET data = ? WHERE seq = ?')
      .run(JSON.stringify({ agentId: 'agt_forged', ownerId: 'forged', kind: 'person' }), targetSeq);

    const after = verifyLedger();
    expect(after.ok).toBe(false);
    expect(after.count).toBe(2);
    expect(after.brokenAt).toBe(targetSeq);
    expect(after.head).toBeUndefined();
  });

  it('keeps node and event counts consistent with raw SQLite tables', () => {
    engine.registerAgent({ ownerId: 'owner-raw', name: 'Raw Agent' });
    const res = engine.offerResource({ agentId: engine.listAgents()[0].id, kind: 'space', title: 'Studio' });
    engine.requestLoan({ resourceId: res.id, borrowerAgentId: (() => {
      const b = engine.registerAgent({ ownerId: 'owner-raw-b', name: 'Raw Borrower' });
      return b.id;
    })() });

    const db = getDb();
    const rawNodes = Number((db.prepare('SELECT COUNT(*) AS c FROM nodes').get() as any).c);
    const rawEdges = Number((db.prepare('SELECT COUNT(*) AS c FROM edges').get() as any).c);
    const rawEvents = Number((db.prepare('SELECT COUNT(*) AS c FROM events').get() as any).c);

    // nodes: 2 agents + 1 resource + kind/category tag nodes (space) = 4+; tag nodes exist.
    expect(rawNodes).toBeGreaterThanOrEqual(countNodes());
    expect(countNodes('agent')).toBe(2);
    expect(countNodes('resource')).toBe(1);
    expect(countNodes('loan')).toBe(1);
    expect(rawEdges).toBeGreaterThanOrEqual(5); // 2 OWNS? (2 agents? only one resource -> 1 OWNS), REQUEST edges + HAS_TAG
    expect(rawEvents).toBe(eventCount());
    expect(verifyLedger()).toMatchObject({ ok: true, count: rawEvents });
  });
});
