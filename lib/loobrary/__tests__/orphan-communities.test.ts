import { filterLiveCommunities } from '../loobricates';
import { buildStoredCorpus } from '../companionLoobrary';

describe('orphan communities', () => {
  const communities: any[] = [
    { id: 'com_live', name: 'Live', description: '', loobricateId: 'loob_live' },
    { id: 'com_orphan', name: 'Smoke Loobricate', description: 'test', loobricateId: 'loob_deleted' },
    { id: 'com_graph', name: 'Graph only', description: 'No Loobricate link' },
  ];

  it('hides a community whose linked Loobricate is gone, keeping live and graph-only ones', () => {
    const live = filterLiveCommunities(communities, ['loob_live']);
    expect(live.map((c) => c.id)).toEqual(['com_live', 'com_graph']);
  });

  it('hides orphan communities and their resources from the companion corpus', () => {
    const rows = [{ _id: 'loob_live', dataType: 'loobricate', type: 'Loobricate', name: 'Live', description: 'A real place', loobricateType: 'venue', joinPolicy: 'open' }];
    const agents = [
      { id: 'agt_orphan', name: 'Orphan owner', kind: 'person', communityId: 'com_orphan' },
      { id: 'agt_live', name: 'Live owner', kind: 'person', communityId: 'com_live' },
    ];
    const resources = [
      { id: 'res_orphan', title: 'Orphan kite', kind: 'item', description: 'Must not be listed', communityId: 'com_orphan', ownerAgentId: 'agt_orphan', availability: 'available', tags: ['item'] },
      { id: 'res_live', title: 'Live ladder', kind: 'item', description: 'Should be listed', communityId: 'com_live', ownerAgentId: 'agt_live', availability: 'available', tags: ['item'] },
    ];
    const corpus = buildStoredCorpus({ loobricateRows: rows, communities, resources: resources as any, agents: agents as any, entryDocs: [] });
    const text = JSON.stringify(corpus);
    expect(text).not.toContain('Smoke Loobricate');
    expect(text).not.toContain('com_orphan');
    expect(text).not.toContain('Orphan kite');
    expect(text).not.toContain('Orphan owner');
    expect(text).toContain('Live ladder');
  });
});
