// Bespoke Party Kit — collectible motif set for the Loobrary lending library.
// Each motif is a pixel-art object you can collect while planning a party. Your
// companion then hunts for the real-world version on the shelf (and beyond).

export type MotifKind = 'Gear' | 'Talent' | 'Space';

export interface MotifResourceLike {
  id?: string;
  title?: string;
  name?: string;
  description?: string;
  category?: string;
  tags?: string[];
  kind?: string;
}

export interface PartyMotif {
  id: string;
  name: string;
  kind: MotifKind;
  blurb: string;
  image: string;
  /** What kind of Loobrary listing counts as the real-world version. */
  matchKinds: string[];
  keywords: string[];
  /** Prompt sent to the user's companion when they send it hunting. */
  huntPrompt: string;
}

export const PARTY_MOTIFS: PartyMotif[] = [
  {
    id: 'speaker-stack',
    name: 'Speaker stack',
    kind: 'Gear',
    blurb: 'A pastel PA tower with enough low end for a yard party.',
    image: '/motifs/speaker-stack.png',
    matchKinds: ['item'],
    keywords: ['speaker', 'pa system', 'pa ', 'sound system', 'amplifier', 'audio'],
    huntPrompt:
      'I am planning a party and collecting the Speaker stack motif. Hunt for a real PA / speaker stack I could borrow nearby: check the Loobrary shelf first, then suggest concrete real-world options, what to ask the owner, and what to check before pickup.',
  },
  {
    id: 'microphone',
    name: 'Microphone',
    kind: 'Gear',
    blurb: 'A wired mic with a mint cable — for speeches, songs and toasts.',
    image: '/motifs/microphone.png',
    matchKinds: ['item'],
    keywords: ['microphone', 'wireless mic', 'vocal mic', 'mic '],
    huntPrompt:
      'I am planning a party and collecting the Microphone motif. Hunt for a real microphone I could borrow nearby: check the Loobrary first, then suggest concrete options and what to confirm before pickup.',
  },
  {
    id: 'dj-decks',
    name: 'DJ decks',
    kind: 'Gear',
    blurb: 'Two platters and a mixer for the living-room dance floor.',
    image: '/motifs/dj-decks.png',
    matchKinds: ['item'],
    keywords: ['dj', 'turntable', 'decks', 'mixing desk', 'controller'],
    huntPrompt:
      'I am planning a party and collecting the DJ decks motif. Hunt for real DJ decks or a controller I could borrow nearby, check the Loobrary, and tell me what to ask about cables and software.',
  },
  {
    id: 'disco-ball',
    name: 'Disco ball',
    kind: 'Gear',
    blurb: 'A pocket-sized mirror ball that turns any room into a dance.',
    image: '/motifs/disco-ball.png',
    matchKinds: ['item'],
    keywords: ['disco', 'mirror ball', 'party light', 'lighting'],
    huntPrompt:
      'I am planning a party and collecting the Disco ball motif. Hunt for a real disco ball or simple party lighting nearby, check the Loobrary, and suggest how to rig it safely.',
  },
  {
    id: 'singer',
    name: 'Singer',
    kind: 'Talent',
    blurb: 'A voice for the room — torch songs, pop or a late-night encore.',
    image: '/motifs/singer.png',
    matchKinds: ['skill', 'service'],
    keywords: ['singer', 'vocalist', 'singing', 'vocal'],
    huntPrompt:
      'I am planning a party and collecting the Singer motif. Hunt for a real singer or vocalist nearby, check the Loobrary, and draft a short, friendly booking ask for me.',
  },
  {
    id: 'dancer',
    name: 'Dancer',
    kind: 'Talent',
    blurb: 'A dancer who gets the floor moving and makes the room brave.',
    image: '/motifs/dancer.png',
    matchKinds: ['skill', 'service'],
    keywords: ['dancer', 'dance', 'choreograph', 'performer'],
    huntPrompt:
      'I am planning a party and collecting the Dancer motif. Hunt for a real dancer or dance performer nearby, check the Loobrary, and suggest a simple set or warm-up they could lead.',
  },
  {
    id: 'main-hall',
    name: 'Main hall',
    kind: 'Space',
    blurb: 'A generous room with a stage, tall doors and room to gather.',
    image: '/motifs/main-hall.png',
    matchKinds: ['space'],
    keywords: ['hall', 'venue', 'studio', 'event space', 'room'],
    huntPrompt:
      'I am planning a party and collecting the Main hall motif. Hunt for a real hall, studio or venue room nearby, check the Loobrary, and compare capacity, access and noise limits.',
  },
  {
    id: 'basement-bar',
    name: 'Basement bar',
    kind: 'Space',
    blurb: 'A low-ceilinged brick room with a counter and a neon sign.',
    image: '/motifs/basement-bar.png',
    matchKinds: ['space', 'service'],
    keywords: ['basement', 'bar', 'cellar', 'club', 'night'],
    huntPrompt:
      'I am planning a party and collecting the Basement bar motif. Hunt for a real basement bar or late-night room nearby, check the Loobrary, and tell me what to ask about hours, capacity and bar service.',
  },
];

export const MOTIF_BY_ID: Record<string, PartyMotif> = PARTY_MOTIFS.reduce(
  (acc, motif) => {
    acc[motif.id] = motif;
    return acc;
  },
  {} as Record<string, PartyMotif>
);

function haystack(resource: MotifResourceLike): string {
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

export function motifMatchesResource(motif: PartyMotif, resource: MotifResourceLike): boolean {
  if (resource.kind && motif.matchKinds.length > 0 && !motif.matchKinds.includes(resource.kind)) {
    return false;
  }
  const hay = haystack(resource);
  if (!hay) return false;
  return motif.keywords.some((keyword) => hay.includes(keyword.toLowerCase()));
}

export function matchingResources(
  motif: PartyMotif,
  resources: MotifResourceLike[]
): MotifResourceLike[] {
  return resources.filter((resource) => motifMatchesResource(motif, resource));
}

export function motifCompletion(collectedIds: string[]): number {
  const unique = new Set(collectedIds.filter((id) => !!MOTIF_BY_ID[id]));
  return unique.size;
}
