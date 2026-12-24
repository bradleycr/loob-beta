import crypto from 'node:crypto';
import { MAX_IMAGES_PER_ITEM, storeImage, type StoredImage } from './imageStorage';

type ResourceKind = 'item' | 'space' | 'skill' | 'service';

const hashSeed = (seed: string) => crypto.createHash('sha256').update(seed).digest();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function initialsFor(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] || 'L').slice(0, 2).toUpperCase();
}

function wrapTitle(title: string, maxChars = 30): string[] {
  const words = title.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
      if (lines.length === 2) break;
    } else {
      line = next;
    }
  }
  if (lines.length < 2 && line) lines.push(line);
  if (lines.length === 0) lines.push('Loobrary');
  return lines.map((l) => (l.length > maxChars ? `${l.slice(0, maxChars - 1)}…` : l));
}

function pickPalette(seed: string): { a: string; b: string; glow: string; accent: string } {
  const h = hashSeed(seed);
  const palettes = [
    { a: '#2b1312', b: '#4b2921', glow: '#ff7d6e', accent: '#ffc857' },
    { a: '#332517', b: '#50242f', glow: '#ff9b7a', accent: '#ffd76e' },
    { a: '#321a1e', b: '#452326', glow: '#ff8c8c', accent: '#ffcc66' },
    { a: '#1e2421', b: '#3a2e2a', glow: '#ffa36c', accent: '#ffe08a' },
  ];
  return palettes[h[0] % palettes.length];
}

function kindLabel(kind: ResourceKind): string {
  return kind === 'item' ? 'ITEM' : kind === 'space' ? 'SPACE' : kind === 'skill' ? 'SKILL' : 'SERVICE';
}

function iconShapes(kind: ResourceKind): string {
  switch (kind) {
    case 'space':
      return `<path d="M4 20V9l8-6 8 6v11H4Z"/><path d="M9 20v-6h6v6"/>`;
    case 'skill':
      return `<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2h5c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3Z"/>`;
    case 'service':
      return `<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.3-.6-.6-2.3 2.4-2.6Z"/>`;
    case 'item':
    default:
      return `<path d="M12 3 3 7.5v9L12 21l9-4.5v-9L12 3Z"/><path d="M3 7.5 12 12l9-4.5"/><path d="M12 12v9"/>`;
  }
}

export function buildLoobricateProfileSvg(input: { name: string; type?: string; seed?: string }): string {
  const seed = input.seed || `${input.name}:${input.type || 'community'}`;
  const palette = pickPalette(seed);
  const h = hashSeed(seed);
  const initials = escapeXml(initialsFor(input.name || 'Loob'));
  const typeLabel = escapeXml((input.type || 'community').toUpperCase().slice(0, 12));
  const dotX = 360 + (h[3] % 90);
  const dotY = 120 + (h[4] % 90);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" role="img" aria-label="${initials} Loobricate avatar">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${palette.a}"/>
      <stop offset="1" stop-color="${palette.b}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.72" cy="0.18" r="0.9">
      <stop offset="0" stop-color="${palette.glow}" stop-opacity="0.72"/>
      <stop offset="1" stop-color="${palette.glow}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="dots" width="26" height="26" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="3" r="1.6" fill="#fff" fill-opacity="0.12"/>
    </pattern>
  </defs>
  <rect width="512" height="512" rx="88" fill="url(#bg)"/>
  <rect width="512" height="512" rx="88" fill="url(#glow)"/>
  <rect width="512" height="512" rx="88" fill="url(#dots)"/>
  <circle cx="256" cy="230" r="${132 + (h[1] % 12)}" fill="none" stroke="#fff" stroke-opacity="0.14" stroke-width="2"/>
  <circle cx="256" cy="230" r="${96 + (h[2] % 10)}" fill="none" stroke="${palette.accent}" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="7 12"/>
  <circle cx="${dotX}" cy="${dotY}" r="8" fill="${palette.accent}" fill-opacity="0.9"/>
  <circle cx="${512 - dotX}" cy="${512 - dotY}" r="6" fill="#fff" fill-opacity="0.55"/>
  <text x="256" y="292" text-anchor="middle" font-family="ui-rounded, 'SF Pro Rounded', system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="148" font-weight="800" fill="#fff7ef" letter-spacing="-6">${initials}</text>
  <text x="256" y="410" text-anchor="middle" font-family="ui-rounded, 'SF Pro Rounded', system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="20" font-weight="700" fill="${palette.accent}" letter-spacing="4.5">${typeLabel}</text>
  <rect x="188" y="432" width="136" height="1.5" fill="#fff" fill-opacity="0.25"/>
</svg>`;
}

export function buildResourceCoverSvg(input: {
  title: string;
  kind: ResourceKind;
  tags?: string[];
  seed?: string;
}): string {
  const seed = input.seed || `${input.kind}:${input.title}`;
  const palette = pickPalette(seed);
  const h = hashSeed(seed);
  const lines = wrapTitle(input.title || 'Loobrary resource', 27).map(escapeXml);
  const tags = (input.tags || [])
    .filter(Boolean)
    .slice(0, 3)
    .map((t) => escapeXml(String(t).replace(/^#/, '').slice(0, 18)));
  const badgeX = 228;
  const badgeY = 400;
  const ringA = 210 + (h[5] % 50);
  const ringB = 160 + (h[6] % 40);
  const titleY = lines.length === 1 ? 420 : 400;
  const tagY = lines.length === 1 ? 526 : 548;

  const tagPills = tags
    .map((tag, index) => {
      const x = 430 + index * 148;
      return `<g transform="translate(${x} ${tagY})">
        <rect width="132" height="40" rx="20" fill="#fff" fill-opacity="0.10" stroke="#fff" stroke-opacity="0.16"/>
        <text x="66" y="26" text-anchor="middle" font-family="ui-rounded, 'SF Pro Rounded', system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="17" font-weight="600" fill="#ffe8d8">#${tag}</text>
      </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800" role="img" aria-label="${escapeXml(input.title)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${palette.a}"/>
      <stop offset="1" stop-color="${palette.b}"/>
    </linearGradient>
    <radialGradient id="glowA" cx="0.18" cy="0.25" r="0.65">
      <stop offset="0" stop-color="${palette.glow}" stop-opacity="0.82"/>
      <stop offset="1" stop-color="${palette.glow}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowB" cx="0.92" cy="0.92" r="0.6">
      <stop offset="0" stop-color="${palette.accent}" stop-opacity="0.42"/>
      <stop offset="1" stop-color="${palette.accent}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="dots" width="30" height="30" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="3" r="1.6" fill="#fff" fill-opacity="0.09"/>
    </pattern>
  </defs>
  <rect width="1200" height="800" fill="url(#bg)"/>
  <rect width="1200" height="800" fill="url(#glowA)"/>
  <rect width="1200" height="800" fill="url(#glowB)"/>
  <rect width="1200" height="800" fill="url(#dots)"/>
  <circle cx="${1080 - (h[7] % 80)}" cy="${130 + (h[8] % 90)}" r="${ringB}" fill="none" stroke="#fff" stroke-opacity="0.08" stroke-width="2"/>
  <circle cx="${120 + (h[9] % 50)}" cy="${690 - (h[10] % 80)}" r="${ringA * 0.52}" fill="none" stroke="${palette.accent}" stroke-opacity="0.22" stroke-width="2" stroke-dasharray="8 14"/>
  <path d="M0 690 C 260 610 430 850 720 740 C 900 670 1040 700 1200 640 L1200 800 L0 800 Z" fill="#120708" fill-opacity="0.28"/>
  <g>
    <circle cx="${badgeX}" cy="${badgeY}" r="128" fill="#1b0d0e" fill-opacity="0.58" stroke="#fff7ef" stroke-opacity="0.18" stroke-width="2"/>
    <circle cx="${badgeX}" cy="${badgeY}" r="112" fill="none" stroke="${palette.glow}" stroke-opacity="0.55" stroke-width="3"/>
    <g transform="translate(${badgeX - 54} ${badgeY - 54}) scale(4.5)" fill="none" stroke="#fff7ef" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      ${iconShapes(input.kind)}
    </g>
  </g>
  <text x="430" y="264" font-family="ui-rounded, 'SF Pro Rounded', system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="22" font-weight="800" fill="${palette.accent}" letter-spacing="5">${kindLabel(input.kind)} · LOOBRARY</text>
  ${lines
    .map(
      (line, index) =>
        `<text x="430" y="${titleY + index * 76}" font-family="ui-rounded, 'SF Pro Rounded', system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="64" font-weight="800" fill="#fff7ef" letter-spacing="-1.5">${line}</text>`
    )
    .join('\n  ')}
  <rect x="430" y="${titleY + (lines.length - 1) * 76 + 34}" width="74" height="8" rx="4" fill="${palette.glow}"/>
  ${tagPills}
  <text x="1040" y="742" text-anchor="end" font-family="ui-rounded, 'SF Pro Rounded', system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="18" font-weight="600" fill="#fff" fill-opacity="0.38" letter-spacing="3">LOOB · CONTENT ADDRESSED</text>
</svg>`;
}

export function svgDataUri(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

export function isPersistableImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const value = url.trim();
  if (!value) return false;
  if (value.startsWith('blob:')) return false;
  return (
    value.startsWith('https://') ||
    value.startsWith('http://') ||
    value.startsWith('/api/uploads/') ||
    value.startsWith('data:image/')
  );
}

export function cleanPhotos(photos: unknown): string[] {
  if (!Array.isArray(photos)) return [];
  return photos
    .filter(isPersistableImageUrl)
    .map((p) => p.trim())
    .filter((p, i, arr) => arr.indexOf(p) === i)
    .slice(0, MAX_IMAGES_PER_ITEM);
}

async function storeGeneratedSvg(svg: string, filename: string, prefix: string): Promise<StoredImage> {
  const bytes = Buffer.from(svg, 'utf8');
  // Unit tests should stay offline and deterministic.
  if (process.env.NODE_ENV === 'test') {
    return {
      url: svgDataUri(svg),
      path: '',
      provider: 'inline',
      size: bytes.byteLength,
      contentType: 'image/svg+xml',
    };
  }
  try {
    return await storeImage({
      bytes,
      contentType: 'image/svg+xml',
      filename,
      prefix,
      allowSvg: true,
    });
  } catch (error) {
    console.warn('[generatedImages] upload failed, using inline SVG fallback:', error instanceof Error ? error.message : error);
    return {
      url: svgDataUri(svg),
      path: '',
      provider: 'inline',
      size: bytes.byteLength,
      contentType: 'image/svg+xml',
    };
  }
}

export async function generateLoobricateProfileImage(input: {
  name: string;
  type?: string;
  seed?: string;
}): Promise<StoredImage> {
  const svg = buildLoobricateProfileSvg(input);
  const digest = crypto.createHash('sha256').update(`${input.seed || ''}:${input.name}:${input.type || ''}`).digest('hex').slice(0, 12);
  return storeGeneratedSvg(svg, `loobricate-${digest}.svg`, 'loobricates');
}

export async function generateResourceCoverImage(input: {
  title: string;
  kind: ResourceKind;
  tags?: string[];
  seed?: string;
}): Promise<StoredImage> {
  const svg = buildResourceCoverSvg(input);
  const digest = crypto.createHash('sha256').update(`${input.seed || ''}:${input.kind}:${input.title}`).digest('hex').slice(0, 12);
  return storeGeneratedSvg(svg, `resource-${digest}.svg`, 'loobrary');
}

export async function ensureLoobricateProfileFields(
  existingPhoto: unknown,
  existingPath: unknown,
  input: { name: string; type?: string; seed?: string }
): Promise<{ profilePhoto: string; profilePhotoPath: string; generated: boolean }> {
  if (isPersistableImageUrl(existingPhoto)) {
    return {
      profilePhoto: existingPhoto.trim(),
      profilePhotoPath: typeof existingPath === 'string' ? existingPath : '',
      generated: false,
    };
  }
  const stored = await generateLoobricateProfileImage(input);
  return { profilePhoto: stored.url, profilePhotoPath: stored.path, generated: true };
}

export async function resolveResourcePhotos(
  existing: unknown,
  input: { title: string; kind: ResourceKind; tags?: string[]; seed?: string }
): Promise<string[]> {
  const cleaned = cleanPhotos(existing);
  if (cleaned.length > 0) return cleaned;
  const stored = await generateResourceCoverImage(input);
  return [stored.url];
}
