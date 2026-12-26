// Pixel-art drawings for a space on the map.
//
// Same rules as the companions in public/creatures/pixel: a 1-px dark outline
// (#3d2e20), flat warm shading, transparent background, crisp edges. Each
// space is drawn as a small standing building on a 16 x 20 pixel grid so it
// stays readable at 44 px and still looks like a landmark at 192 px.
//
// These are original drawings: no logos, no brand marks. Futura House and
// Foresight Berlin Node have their own bespoke buildings; every other space
// gets the building for its type, and a plain cosy house as the default.

export type SpaceIconKey =
  | 'futura-house'
  | 'foresight-node'
  | 'venue'
  | 'community'
  | 'gear'
  | 'talent'
  | 'default';

export type PixelIcon = {
  /** Rows of single-character cells; '.' is transparent. */
  rows: string[];
  /** One colour per non-'.' character. */
  palette: Record<string, string>;
};

export const SPACE_ICON_COLS = 16;
export const SPACE_ICON_ROWS = 20;

const BASE_PALETTE: Record<string, string> = {
  K: '#3d2e20', // outline, the same dark brown the companions use
  w: '#e8a05d', // warm wall
  W: '#ffd8bc', // light plaster
  s: '#bd773a', // wall shadow
  d: '#8a5730', // deep shadow
  r: '#b4534b', // red roof
  R: '#d98070', // red roof light
  u: '#7d63b8', // studio roof (violet)
  U: '#a892d8', // studio roof light
  y: '#ffc857', // lit window
  Y: '#ffe79a', // window highlight
  o: '#ff9a3c', // warm interior light
  b: '#3b5470', // cool glass
  a: '#e8637a', // awning stripe
  A: '#fff3d6', // awning cream
  t: '#dff0ea', // steam
  T: '#ffffff',
  m: '#6f8fa8', // metal body
  M: '#a9c9dd', // metal light
  n: '#43576d', // metal shadow
  g: '#9dffd5', // soft glow
  G: '#63ffb4', // glow core
  c: '#5fb6d6', // canal water
  C: '#a7e4f2', // water glint
  q: '#3f7f9c', // water shadow
  p: '#ff93a4', // pink accent
  e: '#7a4a2b', // wood / door
};

const ICONS: Record<SpaceIconKey, PixelIcon> = {
  // A warm canal-side Berlin house: red roof, two lit windows, a striped cafe
  // awning over the front, sauna steam from the chimney, canal at the door.
  'futura-house': {
    palette: BASE_PALETTE,
    rows: [
      '..........tt....',
      '.........tt.....',
      '.........KKKKK..',
      '..........KdK...',
      '.......KK.KdK...',
      '......KRRKKdK...',
      '.....KRRRRK.....',
      '...KRRRRRRRRK...',
      '..KrrrrrrrrrrK..',
      '..KWWWWWWWWssK..',
      '..KWyYyWyYyssK..',
      '..KWyyyWyyyssK..',
      '..KaaAAaaAAaaK..',
      '..KAAaaAAaaAAK..',
      '..KYyyYseooesK..',
      '..KyyyYseooesK..',
      '..KssssssssddK..',
      '..CCccccccccqq..',
      '..ccccCccccCcc..',
      '..qqqqqqqqqqqq..',
    ],
  },
  // A small futuristic lab: glass dome around a softly glowing core, a two-px
  // antenna with a pink beacon, a metal body on a platform.
  'foresight-node': {
    palette: BASE_PALETTE,
    rows: [
      '.......pp.......',
      '.......nn.......',
      '.......nn.......',
      '.......nn.......',
      '......KKKK......',
      '.....KMMMMK.....',
      '....KMMggMMK....',
      '...KMgGGGGgMK...',
      '...KMggGGggMK...',
      '...KMMMMMMMMK...',
      '..KMMMMMMMMMMK..',
      '..KnMMMMMMMMnK..',
      '..KmmmKGGKmmmK..',
      '..KmmmKGGKmmmK..',
      '..KmmmKggKmmmK..',
      '..KmmMYYYYMmmK..',
      '..KmmMyyyyMmmK..',
      '..KnnnnnnnnnnK..',
      '.KMMMMMMMMMMMMK.',
      '.KnnnnnnnnnnnnK.',
    ],
  },
  // A shop front: pink sign over a striped cafe awning, a tall lit window and
  // a glass door.
  venue: {
    palette: BASE_PALETTE,
    rows: [
      '................',
      '....KKKKKKKK....',
      '....KpAAAApK....',
      '...KKKKKKKKKK...',
      '.KaaAAaaAAaaAAK.',
      '.KAAaaAAaaAAaaK.',
      '.KssssssssssssK.',
      '..KKYYYYKwwwwK..',
      '..KKyyyyKwwwwK..',
      '..KKyYyyKwwwwK..',
      '..KKyyYyKwwwwK..',
      '..KKyyyyKwwwwK..',
      '..KKKKKKKwwwwK..',
      '..KwwwwwwKeoKK..',
      '..KwwwwwwKeoKK..',
      '..KwwwwwwKeoKK..',
      '..KwwwwwwKeeKK..',
      '..KssssssssssK..',
      '.KssssssssssssK.',
      '.KKKKKKKKKKKKKK.',
    ],
  },
  // A community hall: red roof with a pink pennant, cream walls, two lit
  // windows and a tall arched doorway glowing warm.
  community: {
    palette: BASE_PALETTE,
    rows: [
      '.......KKpppp...',
      '.......KKpppp...',
      '.......KK.......',
      '.......KK.......',
      '......KKKK......',
      '.....KRRRRK.....',
      '....KRRRRRRK....',
      '...KRRRRRRRRK...',
      '..KrrrrrrrrrrK..',
      '.KWWWWWWWWWWWWK.',
      '.KyYYyWWWWyYYyK.',
      '.KyyyyWWWWyyyyK.',
      '.KssssWWWWssssK.',
      '.KWWWWKKKKWWWWK.',
      '.KWWWKooooKWWWK.',
      '.KWWWKooooKWWWK.',
      '.KWWWKooooKWWWK.',
      '.KWWWKKKKKKWWWK.',
      '.KssssssssssssK.',
      '.KKKKKKKKKKKKKK.',
    ],
  },
  // A toolbox: amber lid with a dark carry handle, warm orange body, a gold
  // latch in the middle. Reads as tools to borrow even at 44 px.
  gear: {
    palette: BASE_PALETTE,
    rows: [
      '................',
      '................',
      '................',
      '.....KKKKKK.....',
      '....KK....KK....',
      '....KK....KK....',
      '....KK....KK....',
      '.KKKKKKKKKKKKKK.',
      '.KyyyyyyyyyyyyK.',
      '.KYYYYYYYYYYYYK.',
      'KyyyyyyyyyyyyyyK',
      'KKKKKKKKKKKKKKKK',
      '.KooooooooooooK.',
      '.KooooooKKooooK.',
      '.KooooooKKooooK.',
      '.KooooooKKooooK.',
      '.KooooooooooooK.',
      '.KKKKKKKKKKKKKK.',
      '..KddddddddddK..',
      '..KKKKKKKKKKKK..',
    ],
  },
  // A studio: violet roof, a big bright studio window with a centre mullion, a
  // warm doorway, and a gold star above the roof.
  talent: {
    palette: BASE_PALETTE,
    rows: [
      '........yy......',
      '.......yyyy.....',
      '......yyyyyy....',
      '...yyyyyyyyyyy..',
      '....yyyyyyyyy...',
      '.....yyyyyyy....',
      '.....yyy.yyy....',
      '.....KKKKKK.....',
      '....KUUUUUUK....',
      '...KuuuuuuuuK...',
      '..KWWWWWWWWWWK..',
      '..KKYYYYYYYYKK..',
      '..KKyyyyyyyyKK..',
      '..KKyyyKKyyyKK..',
      '..KKyyyyyyyyKK..',
      '..KKKKKKKKKKKK..',
      '..KWWKooooKWWK..',
      '..KWWKooooKWWK..',
      '..KssssssssssK..',
      '.KKKKKKKKKKKKKK.',
    ],
  },
  // The default: a plain cosy house with lit windows and a warm door.
  default: {
    palette: BASE_PALETTE,
    rows: [
      '.......KK.......',
      '......KrrK......',
      '.....KrrrrK.....',
      '....KrrrrrrK....',
      '...KrrrrrrrrK...',
      '..KrrrrrrrrrrK..',
      '..KWWWWWWWWssK..',
      '..KWKyYKKyYKsK..',
      '..KWKyyKKyyKsK..',
      '..KWKKKKKKKKsK..',
      '..KWWWWWWWWssK..',
      '..KWWWKooKWssK..',
      '..KWWWKooKWssK..',
      '..KWWWKooKWssK..',
      '..KWWWKooKWssK..',
      '..KWWWKooKWssK..',
      '..KWWWKeeKWssK..',
      '..KssssssssssK..',
      '.KssssssssssssK.',
      '.KKKKKKKKKKKKKK.',
    ],
  },
};

const normalise = (value: string | null | undefined): string =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Which drawing to show for a space: the two bespoke places by name, then the
 * building for its type, then the default house.
 */
export function pickSpaceIconKey(name: string | null | undefined, type?: string | null): SpaceIconKey {
  const byName = normalise(name);
  if (byName === 'futura house' || byName.startsWith('futura house ')) return 'futura-house';
  if (byName === 'foresight berlin node' || byName.startsWith('foresight berlin node ')) {
    return 'foresight-node';
  }
  switch (normalise(type)) {
    case 'venue':
      return 'venue';
    case 'community':
      return 'community';
    case 'gear':
      return 'gear';
    case 'talent':
      return 'talent';
    default:
      return 'default';
  }
}

export function pixelIconFor(key: SpaceIconKey): PixelIcon {
  return ICONS[key];
}

export function pixelIconKeys(): SpaceIconKey[] {
  return Object.keys(ICONS) as SpaceIconKey[];
}

export type PixelRun = { x: number; y: number; w: number; fill: string };

const runCache = new Map<SpaceIconKey, PixelRun[]>();

/** Horizontal runs of one colour, so the SVG stays small and crisp. */
export function pixelRuns(key: SpaceIconKey): PixelRun[] {
  const cached = runCache.get(key);
  if (cached) return cached;
  const icon = ICONS[key];
  const runs: PixelRun[] = [];
  icon.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) end += 1;
      const fill = icon.palette[ch];
      if (fill) runs.push({ x, y, w: end - x, fill });
      x = end;
    }
  });
  runCache.set(key, runs);
  return runs;
}
