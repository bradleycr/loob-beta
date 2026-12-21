// Seed the Loobrary graph with a believable demo community.
//
// Run:  npx ts-node scripts/seed-loobrary.ts
// Env:  LOOBRARY_DB_PATH (default ./data/loobrary-graph.sqlite, same as the app)
//
// Idempotent: the community and agents use fixed ids, and resources/intents are
// skipped when the same owner already offers the same title / same agent
// already expressed the same text. Uses the engine directly so graph edges,
// tags and the hash-chained event ledger stay consistent.
//
// CommonJS require() on purpose: the root tsconfig targets ESM modules for
// Next.js, and Node runs a ts-node script with no package "type" as CommonJS.

const engine: typeof import('../lib/loobrary/engine') = require('../lib/loobrary/engine');

const COMMUNITY_ID = 'com_loob_beta_commons';

const AGENTS = [
  {
    id: 'agt_mira',
    ownerId: 'demo:mira',
    name: 'Mira the sound engineer',
    description: 'Runs live sound for park jams and small gigs; also cuts 16mm film and builds simple websites.',
  },
  {
    id: 'agt_tobi',
    ownerId: 'demo:tobi',
    name: 'Tobi the workshop host',
    description: 'Keeps a 60 m² workshop studio, a rooftop terrace and a cargo trailer for the neighbourhood.',
  },
  {
    id: 'agt_lena',
    ownerId: 'demo:lena',
    name: 'Lena the baker',
    description: 'Bakes sourdough every week and teaches people to keep a starter alive.',
  },
  {
    id: 'agt_adi',
    ownerId: 'demo:adi',
    name: 'Adi the bike mechanic',
    description: 'Fixes bikes out of a courtyard stand and organises donated-bike drives.',
  },
];

interface SeedResource {
  ownerId: string;
  kind: 'item' | 'space' | 'skill' | 'service';
  title: string;
  description: string;
  category: string;
  tags: string[];
  availability?: 'available' | 'on_request' | 'unavailable';
  location?: { label?: string };
  lendingTerms: { free: boolean; deposit?: number; currency?: string; notes: string };
}

const RESOURCES: SeedResource[] = [
  {
    ownerId: 'agt_mira',
    kind: 'item',
    title: 'PA sound system',
    description:
      'Two powered speakers, a mixer and stands — enough for a park jam or a 60-person yard party. Pick up from Mira, she can show you the basics.',
    category: 'audio',
    tags: ['sound', 'pa', 'events', 'music'],
    lendingTerms: { free: true, notes: 'Free for community events; bring it back with cables coiled.' },
  },
  {
    ownerId: 'agt_tobi',
    kind: 'item',
    title: 'Cargo trailer',
    description: 'Box trailer with a tow hitch, fits a pallet or two of tools, furniture or donated bikes.',
    category: 'transport',
    tags: ['trailer', 'transport', 'cargo', 'moving'],
    availability: 'on_request',
    lendingTerms: { free: true, deposit: 50, currency: 'EUR', notes: '€50 deposit, returned when the trailer comes back with a full tank.' },
  },
  {
    ownerId: 'agt_tobi',
    kind: 'space',
    title: '60 m² studio with workshop bench',
    description:
      'Daylit studio with a heavy workshop bench, hand tools and a sink. Good for repairs, small builds and evening workshops.',
    category: 'studio',
    tags: ['workshop', 'studio', 'tools', 'indoor'],
    location: { label: 'Loob Beta Commons courtyard' },
    lendingTerms: { free: true, notes: 'Free by the evening; leave the bench clear for the next person.' },
  },
  {
    ownerId: 'agt_tobi',
    kind: 'space',
    title: 'Rooftop terrace',
    description: 'Open terrace above the workshop, seats about 40, string lights already up. Great for screenings and dinners.',
    category: 'outdoor',
    tags: ['rooftop', 'terrace', 'events', 'outdoor'],
    location: { label: 'Loob Beta Commons roof' },
    availability: 'on_request',
    lendingTerms: { free: true, notes: 'Book ahead for weekend evenings; quiet after 22:00.' },
  },
  {
    ownerId: 'agt_lena',
    kind: 'skill',
    title: 'Sourdough baking',
    description: 'Two-hour session: feeding a starter, shaping a loaf, baking in a home oven. Bring an apron.',
    category: 'food',
    tags: ['baking', 'sourdough', 'food', 'workshop'],
    lendingTerms: { free: true, notes: 'Free; Lena asks for a jar of flour or a hand with the market stall in return.' },
  },
  {
    ownerId: 'agt_mira',
    kind: 'skill',
    title: 'Light 16mm film editing',
    description: 'Hands-on intro to cutting 16mm film on a viewer and splicer, plus a quick look at scanning the result.',
    category: 'film',
    tags: ['film', 'editing', '16mm', 'workshop'],
    lendingTerms: { free: true, notes: 'Free; Mira supplies a short practice reel.' },
  },
  {
    ownerId: 'agt_adi',
    kind: 'service',
    title: 'Bike repair',
    description: 'Brakes, gears, punctures and bearings fixed at the courtyard stand. You bring the parts, Adi brings the tools.',
    category: 'repair',
    tags: ['bikes', 'repair', 'tools', 'workshop'],
    availability: 'on_request',
    lendingTerms: { free: true, notes: 'Free labour; you cover parts. Tip the community kitty if you can.' },
  },
  {
    ownerId: 'agt_mira',
    kind: 'service',
    title: 'Website setup',
    description: 'A simple one-page site for a community project: domain, hosting and a contact form, set up in an afternoon.',
    category: 'tech',
    tags: ['website', 'web', 'design', 'tech'],
    lendingTerms: { free: true, notes: 'Free for community projects; you pay the domain/hosting costs directly.' },
  },
];

const INTENTS = [
  {
    agentId: 'agt_lena',
    kind: 'need' as const,
    text: 'need a PA for a park jam in July',
    tags: ['pa', 'sound', 'music', 'event'],
    category: 'audio',
  },
  {
    agentId: 'agt_tobi',
    kind: 'offer' as const,
    text: 'can lend a van on weekends',
    tags: ['van', 'transport', 'moving'],
    category: 'transport',
  },
  {
    agentId: 'agt_adi',
    kind: 'need' as const,
    text: 'need a van on a weekend to move donated bikes',
    tags: ['van', 'transport', 'bikes'],
    category: 'transport',
  },
];

function seed() {
  // 1. Community (fixed id, find-or-create)
  const existingCommunity = engine.listCommunities().find((c) => c.id === COMMUNITY_ID);
  const community = engine.registerCommunity({
    id: COMMUNITY_ID,
    name: 'Loob Beta Commons',
    description: 'A neighbourhood commons in the Loob beta: tools, spaces, skills and services shared by four members.',
  });
  console.log(`${existingCommunity ? 'kept' : 'created'} community ${community.id} "${community.name}"`);

  // 2. Agents (fixed ids, find-or-create via engine)
  for (const a of AGENTS) {
    const existing = engine.listAgents().find((x) => x.id === a.id);
    const agent = engine.registerAgent({
      id: a.id,
      ownerId: a.ownerId,
      name: a.name,
      kind: 'person',
      description: a.description,
      communityId: COMMUNITY_ID,
    });
    console.log(`${existing ? 'kept' : 'created'} agent ${agent.id} "${agent.name}" (owner ${agent.ownerId})`);
  }

  // 3. Resources (skip by owner + title so re-runs do not duplicate)
  const existingResources = engine.listResources({ limit: 200 });
  for (const r of RESOURCES) {
    const already = existingResources.some((x) => x.ownerAgentId === r.ownerId && x.title === r.title);
    if (already) {
      console.log(`kept resource "${r.title}"`);
      continue;
    }
    const res = engine.offerResource({
      agentId: r.ownerId,
      kind: r.kind,
      title: r.title,
      description: r.description,
      category: r.category,
      tags: r.tags,
      availability: r.availability,
      location: r.location,
      communityId: COMMUNITY_ID,
      lendingTerms: r.lendingTerms,
    });
    console.log(`created resource ${res.id} "${res.title}" [${res.kind}] tags=${res.tags.join(',')}`);
  }

  // 4. Intents (skip by agent + text)
  for (const i of INTENTS) {
    const already = engine.listIntents({ agentId: i.agentId }).some((x) => x.text === i.text);
    if (already) {
      console.log(`kept intent "${i.text}"`);
      continue;
    }
    const intent = engine.expressIntent({
      agentId: i.agentId,
      kind: i.kind,
      text: i.text,
      tags: i.tags,
      category: i.category,
      communityId: COMMUNITY_ID,
    });
    console.log(`created intent ${intent.id} (${intent.kind}) "${intent.text}"`);
  }

  const s = engine.stats();
  console.log('--- loobrary graph ---');
  console.log(JSON.stringify(s, null, 2));
  if (!s.ledger.ok) {
    console.error('LEDGER VERIFICATION FAILED', s.ledger);
    process.exit(1);
  }
}

seed();
