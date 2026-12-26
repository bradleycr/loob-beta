import * as fs from 'fs';
import * as path from 'path';
import {
  pixelIconKeys,
  pixelIconFor,
  pixelRuns,
  pickSpaceIconKey,
  SPACE_ICON_COLS,
  SPACE_ICON_ROWS,
} from '../lib/map/spaceIconArt';

const HEIGHTS = [44, 96, 192];

function svgFor(key: ReturnType<typeof pickSpaceIconKey>, height: number): string {
  const runs = pixelRuns(key)
    .map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="1" fill="${r.fill}"/>`)
    .join('');
  const width = Math.round((height * SPACE_ICON_COLS) / SPACE_ICON_ROWS);
  return `<svg viewBox="0 0 ${SPACE_ICON_COLS} ${SPACE_ICON_ROWS}" width="${width}" height="${height}" shape-rendering="crispEdges" preserveAspectRatio="xMidYMax meet">${runs}</svg>`;
}

const names: Record<string, string> = {
  'futura-house': 'Futura House (custom)',
  'foresight-node': 'Foresight Berlin Node (custom)',
  venue: 'venue',
  community: 'community',
  gear: 'gear',
  talent: 'talent',
  default: 'default',
};

const companions = ['logis', 'ash', 'harmoni'];

function companionCell(name: string, height: number): string {
  return `<div class="cell"><img src="file://${path.resolve('public/creatures/pixel', name + '.png')}" height="${height}" style="image-rendering:pixelated"/></div>`;
}

const rows = pixelIconKeys()
  .map((key) => {
    const cells = HEIGHTS.map(
      (h) => `<div class="cell"><div class="art">${svgFor(key, h)}</div></div>`
    ).join('');
    const comp =
      key === 'futura-house' || key === 'default'
        ? `<div class="cmp">${companions
            .map((c) => HEIGHTS.map((h) => companionCell(c, h)).join(''))
            .join('')}</div>`
        : '';
    return `<section><h2>${names[key] ?? key} <code>${key}</code></h2><div class="row">${cells}${comp}</div></section>`;
  })
  .join('\n');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  body { background:#f6efe4; color:#3d2e20; font-family:-apple-system,Segoe UI,sans-serif; margin:24px; }
  h1 { font-size:18px; margin:0 0 4px; } p { font-size:12px; margin:0 0 18px; color:#6b5a48;}
  section { border-top:1px solid #d9c9b4; padding:10px 0 14px; }
  h2 { font-size:12px; font-weight:600; margin:0 0 6px; letter-spacing:.02em; color:#6b5a48;}
  .row { display:flex; gap:28px; align-items:flex-end; flex-wrap:wrap; }
  .cell { display:flex; align-items:flex-end; }
  .art { display:flex; align-items:flex-end; }
  .cmp { display:flex; gap:20px; align-items:flex-end; padding-left:24px; border-left:1px dashed #d9c9b4; }
  img { display:block; }
</style></head><body>
<h1>Space icon contact sheet</h1>
<p>Each drawing at 44 / 96 / 192 px tall, beside companion pixel art (logis, ash, harmoni) at the same heights, for style comparison.</p>
${rows}
</body></html>`;

const out = '/Users/bradley/.hermes/kanban/workspaces/t_54ad9cf4/contact-sheet.html';
fs.writeFileSync(out, html);
console.log('wrote', out, 'icons', pixelIconKeys().join(','));
void pixelIconFor;
void SPACE_ICON_ROWS;
