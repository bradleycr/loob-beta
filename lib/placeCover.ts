// Deliberate covers for places that have no photo of their own.
//
// A place without a photo used to fall back to a blurred copy of its avatar,
// which read as an accident. This draws a cover instead: a small scene chosen
// by the place type (a facade for venues, a pegboard for gear, a stage for
// talent, a skyline of neighbours for communities), in the app's dark palette.
// It is a picture of the *kind* of place, never a pretend photograph.

export type PlaceCoverType = 'venue' | 'gear' | 'talent' | 'community';

const FONT = "ui-rounded, 'SF Pro Rounded', system-ui, -apple-system, 'Segoe UI', sans-serif";

export function placeCoverType(type: unknown): PlaceCoverType {
  const t = String(type || '').trim().toLowerCase();
  if (t === 'venue' || t === 'gear' || t === 'talent') return t;
  return 'community';
}

/** Small stable hash so each place gets its own composition. */
function seedOf(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function escapeXml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const PALETTE: Record<PlaceCoverType, { a: string; b: string; glow: string; accent: string; ink: string }> = {
  venue: { a: '#2a1512', b: '#55281f', glow: '#ff8258', accent: '#ffd27a', ink: '#3a1b16' },
  gear: { a: '#0f211d', b: '#1d3b33', glow: '#4fcfa4', accent: '#a8ecc9', ink: '#12221e' },
  talent: { a: '#1a1330', b: '#33214f', glow: '#a279ff', accent: '#ffd88a', ink: '#1a1330' },
  community: { a: '#111a2e', b: '#223254', glow: '#6f9dff', accent: '#ffd27a', ink: '#131c30' },
};

const LABEL: Record<PlaceCoverType, string> = {
  venue: 'VENUE',
  gear: 'GEAR',
  talent: 'TALENT',
  community: 'COMMUNITY',
};

function venueScene(h: number): string {
  const archX = 470 + (h % 60);
  return `<g>
    <rect x="0" y="470" width="1200" height="330" fill="#1a0d0b" fill-opacity="0.55"/>
    <g fill="${PALETTE.venue.ink}" stroke="#fff" stroke-opacity="0.09" stroke-width="3">
      <rect x="330" y="300" width="830" height="360" rx="26"/>
    </g>
    <g fill="none" stroke="#ffd27a" stroke-opacity="0.55" stroke-width="6" stroke-linecap="round">
      <path d="M${archX} 660 V520 a78 78 0 0 1 156 0 V660"/>
      <path d="M${archX + 240} 660 V520 a78 78 0 0 1 156 0 V660"/>
    </g>
    <rect x="${archX + 6}" y="576" width="144" height="84" fill="#ffbd6a" fill-opacity="0.28"/>
    <rect x="${archX + 246}" y="576" width="144" height="84" fill="#ffbd6a" fill-opacity="0.2"/>
    <g>
      <path d="M300 300 L1140 300 L1110 244 L330 244 Z" fill="${PALETTE.venue.accent}" fill-opacity="0.82"/>
      <g fill="${PALETTE.venue.a}" fill-opacity="0.9">
        <rect x="360" y="244" width="52" height="56"/><rect x="470" y="244" width="52" height="56"/>
        <rect x="580" y="244" width="52" height="56"/><rect x="690" y="244" width="52" height="56"/>
        <rect x="800" y="244" width="52" height="56"/><rect x="910" y="244" width="52" height="56"/>
        <rect x="1020" y="244" width="52" height="56"/>
      </g>
      <path d="M330 244 C 560 196 900 196 1110 244" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="4"/>
    </g>
    <g fill="${PALETTE.venue.accent}" fill-opacity="0.9">
      <circle cx="404" cy="208" r="9"/><circle cx="540" cy="192" r="9"/>
      <circle cx="688" cy="186" r="9"/><circle cx="838" cy="192" r="9"/>
      <circle cx="976" cy="208" r="9"/>
    </g>
  </g>`;
}

function gearScene(h: number): string {
  const peg = (x: number, y: number) =>
    `<circle cx="${x}" cy="${y}" r="5" fill="#fff" fill-opacity="0.12"/>`;
  const pegs: string[] = [];
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 17; col += 1) {
      pegs.push(peg(360 + col * 48, 176 + row * 66));
    }
  }
  const offset = (h % 3) * 16;
  return `<g>
    <rect x="320" y="140" width="860" height="540" rx="30" fill="${PALETTE.gear.ink}" fill-opacity="0.82" stroke="#fff" stroke-opacity="0.08" stroke-width="3"/>
    ${pegs.join('')}
    <g fill="none" stroke="#fff7ef" stroke-opacity="0.85" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${470 + offset} 250 v230 a46 46 0 0 0 92 0 V250"/>
      <path d="M${470 + offset} 250 a40 40 0 0 1 92 0"/>
    </g>
    <g fill="none" stroke="${PALETTE.gear.accent}" stroke-opacity="0.9" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${700 + offset} 240 h150"/>
      <path d="M${700 + offset} 240 v210"/>
      <path d="M${742 + offset} 240 l-42 -54 -62 0 34 54"/>
    </g>
    <g fill="none" stroke="#fff7ef" stroke-opacity="0.8" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${960 - offset} 450 l64 -64"/>
      <path d="M${960 - offset} 450 l-44 44"/>
      <path d="M${1000 - offset} 410 l58 58 a34 34 0 0 1 -48 0 l-58 -58"/>
    </g>
    <g fill="${PALETTE.gear.accent}" fill-opacity="0.85">
      <rect x="392" y="560" width="180" height="92" rx="14"/>
      <rect x="600" y="596" width="240" height="56" rx="14" fill="#fff7ef" fill-opacity="0.35"/>
      <rect x="900" y="540" width="220" height="112" rx="16" fill="#fff7ef" fill-opacity="0.28"/>
    </g>
  </g>`;
}

function talentScene(h: number): string {
  const tilt = (h % 5) * 4 - 8;
  return `<g>
    <g opacity="0.9">
      <path d="M300 720 L${700 + tilt} 150 L${840 + tilt} 150 L300 720 Z" fill="${PALETTE.talent.glow}" fill-opacity="0.16"/>
      <path d="M1150 720 L${760 + tilt} 150 L${900 + tilt} 150 L1150 720 Z" fill="${PALETTE.talent.accent}" fill-opacity="0.12"/>
      <path d="M560 720 L${820 + tilt} 150 L${1080 + tilt} 150 L1150 720 Z" fill="#fff" fill-opacity="0.06"/>
    </g>
    <g stroke="${PALETTE.talent.accent}" stroke-opacity="0.55" stroke-width="6" fill="none">
      <circle cx="1010" cy="300" r="150" stroke-dasharray="10 20"/>
      <circle cx="1010" cy="300" r="96"/>
    </g>
    <g fill="#fff7ef">
      <g transform="translate(1010 300) scale(3.4)" fill="none" stroke="#fff7ef" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <rect x="-8" y="-16" width="16" height="26" rx="8"/>
        <path d="M-12 -6 h24"/>
        <path d="M0 10 v18"/>
        <path d="M-8 28 h16"/>
        <path d="M-14 -10 a14 14 0 0 0 28 0"/>
      </g>
    </g>
    <g fill="${PALETTE.talent.accent}">
      <circle cx="520" cy="236" r="7"/><circle cx="640" cy="182" r="5"/>
      <circle cx="450" cy="330" r="4"/><circle cx="1220" cy="470" r="6"/>
    </g>
    <ellipse cx="760" cy="720" rx="330" ry="34" fill="#000" fill-opacity="0.34"/>
  </g>`;
}

function communityScene(h: number): string {
  const roofs = [
    { x: 360, w: 150, h: 190 + ((h >> 2) % 50) },
    { x: 520, w: 190, h: 250 + ((h >> 4) % 60) },
    { x: 720, w: 140, h: 160 + ((h >> 6) % 40) },
    { x: 870, w: 210, h: 280 + ((h >> 8) % 70) },
    { x: 1090, w: 120, h: 200 + ((h >> 10) % 40) },
  ];
  const base = 690;
  const houses = roofs
    .map((r) => {
      const y = base - r.h;
      return `<g>
        <path d="M${r.x} ${base} V${y} L${r.x + r.w / 2} ${y - 46} L${r.x + r.w} ${y} V${base} Z" fill="${PALETTE.community.ink}" stroke="#fff" stroke-opacity="0.1" stroke-width="3"/>
        <g fill="${PALETTE.community.accent}" fill-opacity="0.82">
          <rect x="${r.x + 22}" y="${y + 34}" width="26" height="32" rx="4"/>
          <rect x="${r.x + r.w - 48}" y="${y + 34}" width="26" height="32" rx="4"/>
          <rect x="${r.x + r.w / 2 - 13}" y="${y + 96}" width="26" height="32" rx="4"/>
        </g>
      </g>`;
    })
    .join('');
  const nodes = [
    [430, 232],
    [640, 170],
    [840, 226],
    [1030, 186],
    [1120, 300],
  ];
  const links = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [1, 3],
  ];
  return `<g>
    <circle cx="1010" cy="196" r="66" fill="${PALETTE.community.accent}" fill-opacity="0.28"/>
    ${links
      .map(
        ([a, b]) =>
          `<line x1="${nodes[a][0]}" y1="${nodes[a][1]}" x2="${nodes[b][0]}" y2="${nodes[b][1]}" stroke="#fff" stroke-opacity="0.2" stroke-width="3" stroke-dasharray="6 10"/>`
      )
      .join('')}
    ${nodes
      .map(
        ([x, y], i) =>
          `<g><circle cx="${x}" cy="${y}" r="${34 - (i % 2) * 6}" fill="${PALETTE.community.ink}" stroke="${PALETTE.community.glow}" stroke-width="4" stroke-opacity="0.85"/><circle cx="${x}" cy="${y - 6}" r="9" fill="#fff7ef" fill-opacity="0.9"/><path d="M${x - 14} ${y + 16} a14 14 0 0 1 28 0 Z" fill="#fff7ef" fill-opacity="0.9"/></g>`
      )
      .join('')}
    ${houses}
  </g>`;
}

/**
 * A deterministic 1200x800 cover for a place, drawn from its type and name.
 * Pure string output so it can be rendered on the server or in the browser.
 */
export function buildPlaceCoverSvg(input: { name: string; type?: string }): string {
  const type = placeCoverType(input.type);
  const palette = PALETTE[type];
  const seed = seedOf(`${type}:${input.name || 'Loob'}`);
  const scene =
    type === 'venue'
      ? venueScene(seed)
      : type === 'gear'
        ? gearScene(seed)
        : type === 'talent'
          ? talentScene(seed)
          : communityScene(seed);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800" role="img" aria-label="${escapeXml(LABEL[type])} cover">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${palette.a}"/>
      <stop offset="1" stop-color="${palette.b}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.76" cy="0.2" r="0.8">
      <stop offset="0" stop-color="${palette.glow}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${palette.glow}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grain" width="34" height="34" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="3" r="1.7" fill="#fff" fill-opacity="0.07"/>
    </pattern>
    <linearGradient id="vignette" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.45" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.42"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#bg)"/>
  <rect width="1200" height="800" fill="url(#glow)"/>
  <rect width="1200" height="800" fill="url(#grain)"/>
  ${scene}
  <rect width="1200" height="800" fill="url(#vignette)"/>
  <text x="1152" y="760" text-anchor="end" font-family="${FONT}" font-size="20" font-weight="800" fill="${palette.accent}" fill-opacity="0.72" letter-spacing="5">${escapeXml(LABEL[type])}</text>
</svg>`;
}

/** Data URI for use in an <img src>. Works in the browser and on the server. */
export function placeCoverDataUri(input: { name: string; type?: string }): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildPlaceCoverSvg(input))}`;
}
