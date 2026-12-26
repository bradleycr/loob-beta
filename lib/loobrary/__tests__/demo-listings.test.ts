// Demo listings: QA drill rows are hidden, seed-character listings are examples.
// Everything is decided by exact id on the server — never by a name.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { putNode, addEdge } from '../db';
import { _resetLoobraryDbForTests } from '../http';
import {
  listResources,
  countResourcesByCommunity,
  getResource,
  getCommunityGraph,
  searchGraph,
  stats,
  requestLoan,
  listLoans,
  listAgents,
  registerAgent,
  offerResource,
  registerCommunity,
  getAgentBriefing,
} from '../engine';
import { startNegotiation } from '../negotiation';
import {
  SEED_AGENT_IDS,
  TEST_AGENT_IDS,
  HIDDEN_RESOURCE_IDS,
  isExampleResource,
  isHiddenResource,
  isHiddenAgent,
  isTestAgentId,
  isSeedAgentId,
} from '../demoListings';
import {
  formatCompanionLoobraryBlock,
  totalsForVisible,
  visibleCorpus,
  type StoredCorpus,
} from '../companionLoobrary';

const QA_RESOURCE_ID = 'res_e9e1fa5f6438d168';
const QA_AGENT_ID = 'agt_a8dad85160169019';
const COMMUNITY_ID = 'com_loob_beta_commons';

let tmpDir: string;
let fileCounter = 0;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loobrary-demo-'));
});

beforeEach(() => {
  fileCounter += 1;
  _resetLoobraryDbForTests(path.join(tmpDir, `demo-${fileCounter}.sqlite`));
});

afterEach(() => {
  _resetLoobraryDbForTests();
});

afterAll(() => {
  _resetLoobraryDbForTests();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function seedAgent(id: string, name: string, ownerId: string) {
  putNode(id, 'agent', name, {
    id,
    ownerId,
    name,
    kind: 'person',
    description: '',
    createdAt: new Date().toISOString(),
  });
}

function seedResource(id: string, ownerAgentId: string, overrides: Record<string, any> = {}) {
  const now = new Date().toISOString();
  const data = {
    id,
    kind: 'item',
    title: 'Seed listing',
    description: 'A sample listing',
    tags: ['item'],
    communityId: COMMUNITY_ID,
    ownerAgentId,
    availability: 'available',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
  putNode(id, 'resource', data.title, data);
  addEdge(ownerAgentId, id, 'OWNS');
  if (data.communityId) addEdge(id, data.communityId, 'IN_COMMUNITY');
  return data;
}

function seedCommons() {
  putNode(COMMUNITY_ID, 'community', 'Loob Beta Commons', {
    id: COMMUNITY_ID,
    name: 'Loob Beta Commons',
    description: 'The shared commons',
    createdAt: new Date().toISOString(),
  });
}

describe('demoListings id lists match the seed script', () => {
  it('lists the four seed characters and the QA drill by exact id', () => {
    expect([...SEED_AGENT_IDS].sort()).toEqual(['agt_adi', 'agt_lena', 'agt_mira', 'agt_tobi']);
    expect(TEST_AGENT_IDS).toContain(QA_AGENT_ID);
    expect(HIDDEN_RESOURCE_IDS).toContain(QA_RESOURCE_ID);
  });

  it('decides by id only, so a name that sounds like a seed character proves nothing', () => {
    expect(isSeedAgentId('agt_mira')).toBe(true);
    expect(isSeedAgentId('Mira the sound engineer')).toBe(false);
    expect(
      isExampleResource({ ownerAgentId: 'agt_random_real_person' })
    ).toBe(false);
    expect(isHiddenAgent({ id: 'agt_mira' })).toBe(false);
    expect(isTestAgentId('agt_a8dad85160169019')).toBe(true);
    expect(isHiddenResource({ id: 'res_something_else', ownerAgentId: 'agt_mira' })).toBe(false);
    expect(isHiddenResource({ id: QA_RESOURCE_ID, ownerAgentId: 'agt_real' })).toBe(true);
  });
});

describe('QA drill listing is hidden everywhere without deleting it', () => {
  beforeEach(() => {
    seedCommons();
    seedAgent(QA_AGENT_ID, 'qa_reboot', 'qa-owner');
    seedResource(QA_RESOURCE_ID, QA_AGENT_ID, {
      title: 'QA Share a Resource Drill',
      description: 'drill drill',
      tags: ['drill'],
    });
  });

  it('never appears in public lists, counts, search, graph or stats', () => {
    expect(listResources({ limit: 200 }).map((r) => r.id)).not.toContain(QA_RESOURCE_ID);
    expect(countResourcesByCommunity()[COMMUNITY_ID] || 0).toBe(0);
    expect(searchGraph('QA Share a Resource Drill').some((h: any) => h.id === QA_RESOURCE_ID)).toBe(false);
    expect(searchGraph('drill').some((h: any) => h.id === QA_RESOURCE_ID)).toBe(false);
    const graph = getCommunityGraph(COMMUNITY_ID);
    expect(JSON.stringify(graph)).not.toContain(QA_RESOURCE_ID);
    expect(JSON.stringify(graph)).not.toContain('QA Share a Resource Drill');
    expect(stats().nodes.resources).toBe(0);
  });

  it('cannot be fetched, borrowed or listed as a person, yet the row still exists', () => {
    expect(() => getResource(QA_RESOURCE_ID)).toThrow(/No resource/);
    expect(listAgents().map((a) => a.id)).not.toContain(QA_AGENT_ID);
    const borrower = registerAgent({ ownerId: 'owner-real-borrower', name: 'Real Borrower' });
    expect(() =>
      requestLoan({ resourceId: QA_RESOURCE_ID, borrowerAgentId: borrower.id })
    ).toThrow(/No resource/);
    expect(listLoans({}).length).toBe(0);
    // Reversible: the record is untouched in the database.
    expect(isHiddenResource({ id: QA_RESOURCE_ID })).toBe(true);
  });
});

describe('seed-character listings are examples decided by exact owner id', () => {
  beforeEach(() => {
    seedCommons();
    seedAgent('agt_mira', 'Mira the sound engineer', 'demo:mira');
    seedResource('res_seed_pa', 'agt_mira', {
      title: 'PA sound system',
      description: 'Speakers',
      tags: ['sound'],
    });
  });

  it('flags seed listings as examples in lists, detail and graph', () => {
    const listed = listResources({ limit: 200 }).find((r) => r.id === 'res_seed_pa')!;
    expect(listed.example).toBe(true);
    expect(getResource('res_seed_pa').example).toBe(true);
    const graph = getCommunityGraph(COMMUNITY_ID);
    const node = graph.nodes.resources.find((r: any) => r.id === 'res_seed_pa') as any;
    expect(node.example).toBe(true);
  });

  it("never labels a real person's listing as an example, even with the same name", () => {
    const real = registerAgent({ ownerId: 'owner-real-mira', name: 'Mira the sound engineer' });
    const kettle = offerResource({
      agentId: real.id,
      kind: 'item',
      title: 'Electric kettle (1.7L)',
      description: 'A real kettle',
    });
    const listed = listResources({ limit: 200 }).find((r) => r.id === kettle.id)!;
    expect(listed.example).toBe(false);
    expect(getResource(kettle.id).example).toBe(false);
    // and the real listing comes back normal, not hidden
    expect(listed.title).toBe('Electric kettle (1.7L)');
  });

  it('refuses a loan and a negotiation on an example with a plain message', async () => {
    const borrower = registerAgent({ ownerId: 'owner-borrower-x', name: 'Borrower X' });
    expect(() =>
      requestLoan({ resourceId: 'res_seed_pa', borrowerAgentId: borrower.id })
    ).toThrow(/example listing, not a real neighbour/);
    await expect(
      startNegotiation({ resourceId: 'res_seed_pa', borrowerAgentId: borrower.id })
    ).rejects.toMatchObject({ status: 409, code: 'example_listing' });
    expect(listLoans({}).length).toBe(0);
    // the example itself stays visible
    expect(listResources({ limit: 200 }).map((r) => r.id)).toContain('res_seed_pa');
  });

  it('still allows borrowing a real listing in the same community', () => {
    const lender = registerAgent({ ownerId: 'owner-lender-real', name: 'Real Lender' });
    const real = offerResource({
      agentId: lender.id,
      kind: 'item',
      title: 'Real drill',
      description: 'An actual power drill',
    });
    const borrower = registerAgent({ ownerId: 'owner-borrower-y', name: 'Borrower Y' });
    const loan = requestLoan({ resourceId: real.id, borrowerAgentId: borrower.id });
    expect(loan.status).toBe('requested');
    expect(loan.resourceId).toBe(real.id);
  });
});

describe('companions count real listings and examples separately', () => {
  const baseResource = (over: Partial<any>): any => ({
    id: 'r',
    title: 't',
    kind: 'item',
    description: '',
    category: '',
    tags: [],
    locationLabel: '',
    latitude: null,
    longitude: null,
    communityId: null,
    communityName: null,
    ownerAgentId: 'a',
    ownerName: 'n',
    ownerId: null,
    isPrivate: false,
    availability: 'available',
    createdAt: new Date().toISOString(),
    ...over,
  });

  it('says so warmly and invites sharing when there are only examples', () => {
    const corpus: StoredCorpus = {
      loobricates: [],
      resources: [
        baseResource({ id: 'res_seed_pa', title: 'PA sound system', example: true, ownerAgentId: 'agt_mira' }),
      ],
      people: [],
      events: [],
    };
    const visible = visibleCorpus(corpus, { userId: null, isAdmin: false } as any);
    const totals = totalsForVisible(visible, []);
    expect(totals.realListings).toBe(0);
    expect(totals.exampleListings).toBe(1);
    const block = formatCompanionLoobraryBlock([], totals);
    expect(block).toMatch(/no real listings yet/i);
    expect(block).toContain('Share something of your own');
    expect(block).toContain('1 example listing');
  });
});
