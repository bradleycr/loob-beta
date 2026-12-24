// Bespoke host-an-event catalogue: the pixel-art things a host might need.
// The host names an event and picks needs; their companion finds the real
// versions, negotiates with other owners' agents and asks for a green light.

export type NeedKind = 'Space' | 'Gear' | 'Talent' | 'Food & drink' | 'Crew';

export interface NeedResourceLike {
  id?: string;
  title?: string;
  name?: string;
  description?: string;
  category?: string;
  tags?: string[];
  kind?: string;
  availability?: string;
  ownerName?: string | null;
  owner?: string | { name?: string } | null;
}

export interface EventNeed {
  id: string;
  name: string;
  kind: NeedKind;
  blurb: string;
  image: string;
  /** What kind of Loobrary listing counts as the real-world version. */
  matchKinds: string[];
  keywords: string[];
}

export const EVENT_NEEDS: EventNeed[] = [
  {
    id: 'main-hall',
    name: 'Main hall',
    kind: 'Space',
    blurb: 'A generous room with a stage, tall doors and room to gather.',
    image: '/motifs/main-hall.png',
    matchKinds: ['space'],
    keywords: ['hall', 'venue', 'studio', 'event space', 'room'],
  },
  {
    id: 'basement-bar',
    name: 'Basement bar',
    kind: 'Space',
    blurb: 'A low-ceilinged brick room with a counter and a neon sign.',
    image: '/motifs/basement-bar.png',
    matchKinds: ['space', 'service'],
    keywords: ['basement', 'bar', 'cellar', 'club', 'night'],
  },
  {
    id: 'catering',
    name: 'Catering',
    kind: 'Food & drink',
    blurb: 'A cloche and a long table, the food that keeps people dancing.',
    image: '/motifs/catering.png',
    matchKinds: ['service', 'item'],
    keywords: ['catering', 'food', 'chef', 'menu', 'dinner', 'snacks'],
  },
  {
    id: 'bar-service',
    name: 'Bar service',
    kind: 'Food & drink',
    blurb: 'Someone steady behind the bar, with drinks and glassware.',
    image: '/motifs/bar-service.png',
    matchKinds: ['service', 'item'],
    keywords: ['bar service', 'bartender', 'drinks', 'cocktail', 'beverage'],
  },
  {
    id: 'speaker-stack',
    name: 'Speaker stack',
    kind: 'Gear',
    blurb: 'A pastel PA tower with enough low end for a yard party.',
    image: '/motifs/speaker-stack.png',
    matchKinds: ['item'],
    keywords: ['speaker', 'pa system', 'pa ', 'sound system', 'amplifier', 'audio'],
  },
  {
    id: 'microphone',
    name: 'Microphone',
    kind: 'Gear',
    blurb: 'A wired mic with a mint cable, for speeches, songs and toasts.',
    image: '/motifs/microphone.png',
    matchKinds: ['item'],
    keywords: ['microphone', 'wireless mic', 'vocal mic', 'mic '],
  },
  {
    id: 'dj-decks',
    name: 'DJ decks',
    kind: 'Gear',
    blurb: 'Two platters and a mixer for the living-room dance floor.',
    image: '/motifs/dj-decks.png',
    matchKinds: ['item'],
    keywords: ['dj', 'turntable', 'decks', 'mixing desk', 'controller'],
  },
  {
    id: 'party-lights',
    name: 'Party lights',
    kind: 'Gear',
    blurb: 'A sagging string of bulbs that turns the room into an occasion.',
    image: '/motifs/party-lights.png',
    matchKinds: ['item'],
    keywords: ['party lights', 'string lights', 'festoon', 'lighting', 'lamps'],
  },
  {
    id: 'disco-ball',
    name: 'Disco ball',
    kind: 'Gear',
    blurb: 'A pocket-sized mirror ball that turns any room into a dance.',
    image: '/motifs/disco-ball.png',
    matchKinds: ['item'],
    keywords: ['disco', 'mirror ball', 'party light', 'lighting'],
  },
  {
    id: 'tables-seating',
    name: 'Tables & seating',
    kind: 'Gear',
    blurb: 'Long tables, folding chairs and room for everyone to sit.',
    image: '/motifs/tables-seating.png',
    matchKinds: ['item'],
    keywords: ['table', 'seating', 'chairs', 'bench', 'stool'],
  },
  {
    id: 'singer',
    name: 'Singer',
    kind: 'Talent',
    blurb: 'A voice for the room: torch songs, pop or a late-night encore.',
    image: '/motifs/singer.png',
    matchKinds: ['skill', 'service'],
    keywords: ['singer', 'vocalist', 'singing', 'vocal'],
  },
  {
    id: 'dancer',
    name: 'Dancer',
    kind: 'Talent',
    blurb: 'A dancer who gets the floor moving and makes the room brave.',
    image: '/motifs/dancer.png',
    matchKinds: ['skill', 'service'],
    keywords: ['dancer', 'dance', 'choreograph', 'performer'],
  },
  {
    id: 'photographer',
    name: 'Photographer',
    kind: 'Talent',
    blurb: 'Someone to catch the speeches, the confetti and the good light.',
    image: '/motifs/photographer.png',
    matchKinds: ['skill', 'service'],
    keywords: ['photographer', 'photography', 'photo shoot', 'camera', 'headshot'],
  },
  {
    id: 'volunteers',
    name: 'Volunteers',
    kind: 'Crew',
    blurb: 'A few good people for setup, door, drinks and packing down.',
    image: '/motifs/volunteers.png',
    matchKinds: ['skill', 'service'],
    keywords: ['volunteer', 'crew', 'helper', 'usher', 'door staff', 'stagehand'],
  },
  {
    id: 'first-aid',
    name: 'First aid',
    kind: 'Crew',
    blurb: 'A stocked kit and someone calm who knows how to use it.',
    image: '/motifs/first-aid.png',
    matchKinds: ['item', 'service', 'skill'],
    keywords: ['first aid', 'medic', 'paramedic', 'safety kit', 'harm reduction'],
  },
];

export const NEED_BY_ID: Record<string, EventNeed> = EVENT_NEEDS.reduce(
  (acc, need) => {
    acc[need.id] = need;
    return acc;
  },
  {} as Record<string, EventNeed>
);

function haystack(resource: NeedResourceLike): string {
  const tags = Array.isArray(resource.tags) ? resource.tags.join(' ') : '';
  return [
    resource.title || resource.name || '',
    resource.description || '',
    resource.category || '',
    tags,
  ]
    .join(' ')
    .toLowerCase();
}

export function needMatchesResource(need: EventNeed, resource: NeedResourceLike): boolean {
  if (resource.kind && need.matchKinds.length > 0 && !need.matchKinds.includes(resource.kind)) {
    return false;
  }
  const hay = haystack(resource);
  if (!hay) return false;
  return need.keywords.some((keyword) => hay.includes(keyword.toLowerCase()));
}

export function matchingResources(
  need: EventNeed,
  resources: NeedResourceLike[]
): NeedResourceLike[] {
  return resources.filter((resource) => needMatchesResource(need, resource));
}

export interface HostEventPromptInput {
  name: string;
  needIds: string[];
  customNeeds?: string[];
  companionName?: string;
  shelfResources?: NeedResourceLike[];
}

function cleanCustomNeeds(customNeeds: string[] | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of customNeeds || []) {
    const value = String(raw || '').trim().slice(0, 60);
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= 8) break;
  }
  return out;
}

function resourceLabel(resource: NeedResourceLike): string {
  const title = resource.title || resource.name || 'Untitled listing';
  const ownerValue = resource.ownerName || resource.owner;
  const owner =
    typeof ownerValue === 'string'
      ? ownerValue
      : ownerValue && typeof ownerValue === 'object'
        ? ownerValue.name
        : '';
  return owner ? `${title} (${owner})` : title;
}

/**
 * Prompt sent to the host's companion. Covers sourcing, agent-to-agent
 * negotiation, whole-event coherence, trust gates, batched updates and the
 * green-light email that ends the run.
 */
export function buildHostPrompt({
  name,
  needIds,
  customNeeds,
  companionName,
  shelfResources,
}: HostEventPromptInput): string {
  const eventName = (name || '').trim().slice(0, 80) || 'my event';
  const needs: EventNeed[] = [];
  const seen = new Set<string>();
  for (const id of needIds) {
    const need = NEED_BY_ID[id];
    if (!need || seen.has(id)) continue;
    seen.add(id);
    needs.push(need);
  }
  const custom = cleanCustomNeeds(customNeeds);

  const needLine = [
    ...needs.map((need) => `${need.name} (${need.kind})`),
    ...custom.map((value) => `${value} (added by me)`),
  ].join(', ');

  const lines: string[] = [];
  lines.push(
    `${companionName ? companionName + ', ' : ''}I'm hosting an event called "${eventName}".`
  );
  lines.push(`What I need: ${needLine || 'help shaping the plan'}.`);
  lines.push('');
  lines.push('Act as my event producer and go out to make this happen:');
  lines.push(
    '- Find real options for each need on the Loobrary first, then people and places listed on the map and beyond. Reach out to the owners’ agents and negotiate back and forth on availability, price, timing and terms.'
  );
  lines.push(
    '- Make the pieces work together as one event: capacity, power, sound, light, food, crew, setup and location. Compare locations and value, and push for the best deal for me, not just the first yes.'
  );
  lines.push(
    '- Respect trust gates. If a venue, hall or object needs me to have visited, been within its geofence, or scanned a Loobricate’s QR code at the location, do not try to bypass it. Flag it and tell me what I need to unlock.'
  );
  lines.push(
    '- Batch your work. Do not ping me for every step. Keep comparing and negotiating, and only stop for my green light when there is a real decision: a deal to confirm, a trade-off, a deposit, or a blocker.'
  );
  lines.push(
    '- When you need me, send one batched email/notification with the plan, the shortlisted options, the proposed terms, and exactly what you need my OK on. Otherwise, keep going and come back with one clear plan.'
  );

  if (shelfResources) {
    lines.push('');
    lines.push('Loobrary shelf right now:');
    if (needs.length === 0) {
      lines.push('- Nothing selected yet.');
    } else {
      for (const need of needs) {
        const matches = matchingResources(need, shelfResources).slice(0, 3);
        lines.push(
          `- ${need.name}: ${
            matches.length > 0 ? matches.map(resourceLabel).join('; ') : 'nothing listed yet'
          }`
        );
      }
    }
    if (custom.length > 0) {
      lines.push(`- Also look for: ${custom.join(', ')}.`);
    }
  }

  return lines.join('\n');
}

// Backwards-compatible aliases for older imports.
export type MotifKind = NeedKind;
export type PartyMotif = EventNeed;
export const PARTY_MOTIFS = EVENT_NEEDS;
export const MOTIF_BY_ID = NEED_BY_ID;
export const motifMatchesResource = needMatchesResource;
