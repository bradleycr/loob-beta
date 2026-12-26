import { ImageResponse } from 'next/og';
import { placePreviewColors, sharedPlaceFromRow, type SharedPlace } from '../../../../lib/placeShare';
import { resolveViewablePlace } from '../../../../lib/placeServer';

// The picture WhatsApp, Signal, Slack and X show under a shared place link,
// for places without a photo of their own. Public fields only, and the same
// answer as the page: an unknown id and an invite-only place both get the
// generic Loob card, never a name.
export const runtime = 'nodejs';

const SIZE = { width: 1200, height: 630 };

const KIND_LABELS: Record<string, string> = {
  venue: 'VENUE',
  gear: 'GEAR',
  talent: 'SKILL',
  community: 'COMMUNITY',
};

function card(opts: { name: string; kind: string; line: string; colors: { a: string; b: string; accent: string }; big?: boolean }) {
  const { name, kind, line, colors, big } = opts;
  const nameSize = big ? 40 : name.length > 42 ? 54 : name.length > 22 ? 68 : 84;
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: `linear-gradient(135deg, ${colors.a} 0%, ${colors.b} 100%)`,
          color: '#ffffff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', fontSize: 26, letterSpacing: 4, color: colors.accent }}>
          {kind}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: nameSize, lineHeight: 1.1, fontWeight: 700 }}>{name}</div>
          {line ? (
            <div style={{ display: 'flex', marginTop: 22, fontSize: 30, lineHeight: 1.35, color: 'rgba(255,255,255,0.8)' }}>
              {line}
            </div>
          ) : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', fontSize: 30, fontWeight: 700, color: 'rgba(255,255,255,0.9)' }}>
          Loob
        </div>
      </div>
    ),
    SIZE
  );
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  let place: SharedPlace | null = null;
  try {
    const found = await resolveViewablePlace(id);
    place = found ? sharedPlaceFromRow(found.row) : null;
  } catch {
    place = null;
  }

  if (!place) {
    return card({
      name: 'Loob',
      kind: 'PLACES AROUND YOU',
      line: 'A place to borrow, lend and meet nearby.',
      colors: { a: '#111a2e', b: '#223254', accent: '#ffd27a' },
      big: true,
    });
  }

  return card({
    name: place.name,
    kind: KIND_LABELS[place.type] || KIND_LABELS.community,
    line: place.oneLine || place.address,
    colors: placePreviewColors(place.type),
  });
}
