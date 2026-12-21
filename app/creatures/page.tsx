
import { CREATURES, creatureStats } from '@/lib/companions';

type Creature = {
  id: string;
  name: string;
  role: string;
  description: string;
  icon: string;
  accent: string;
  traits: string[];
  stats: Record<string, number>;
};

// Rendered from the same roster the in-app picker uses (lib/companions.ts).
const creatures: Creature[] = CREATURES.map((c) => ({
  id: c.id,
  name: c.name,
  role: c.role,
  description: c.description,
  icon: c.icon,
  accent: c.accent,
  traits: c.traits,
  stats: creatureStats[c.id]?.strengths ?? {},
}));

const sizes = [
  { px: 140, label: '140px' },
  { px: 64, label: '64px' },
  { px: 40, label: '40px' },
  { px: 28, label: '28px' },
];

export const metadata = {
  title: 'Loob Companions — Creature Gallery',
  description: 'Meet the six bespoke companions of Loob.',
};

export default function CreaturesGalleryPage() {
  return (
    <main
      style={{
        minHeight: '100vh',
        background:
          'radial-gradient(circle at 20% 0%, #1c2444 0%, #0f1424 45%, #080b16 100%)',
        color: '#f4f6ff',
        padding: '40px 24px 72px',
        fontFamily: 'var(--font-loob, Comfortaa), system-ui, sans-serif',
      }}
    >
      <header style={{ maxWidth: 1180, margin: '0 auto 36px' }}>
        <p
          style={{
            fontSize: 12,
            letterSpacing: '0.32em',
            textTransform: 'uppercase',
            color: '#ffc4bc',
            margin: 0,
          }}
        >
          Loob Companion Creatures
        </p>
        <h1 style={{ fontSize: 40, margin: '10px 0 8px', fontWeight: 700 }}>
          Choose your companion
        </h1>
        <p style={{ margin: 0, color: '#9aa4c4', fontSize: 16, maxWidth: 640, lineHeight: 1.5 }}>
          Six original, hand-drawn creatures — one for every instinct. Shown below at full size and
          down to 28px to prove they stay legible everywhere in the app.
        </p>
      </header>

      <section
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: 24,
        }}
      >
        {creatures.map((creature) => {
          const glow = `${creature.accent}33`;
          const glowSoft = `${creature.accent}00`;
          return (
            <article
              key={creature.id}
              style={{
                borderRadius: 24,
                border: '1px solid rgba(255,255,255,0.08)',
                background:
                  'linear-gradient(160deg, rgba(36,42,70,0.92) 0%, rgba(18,22,38,0.96) 70%)',
                padding: 20,
                boxShadow: '0 24px 50px rgba(0,0,0,0.35)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  gap: 18,
                  alignItems: 'center',
                }}
              >
                <div
                  style={{
                    width: 220,
                    height: 220,
                    flexShrink: 0,
                    borderRadius: 22,
                    background: `radial-gradient(circle at 50% 62%, ${glow} 0%, ${glowSoft} 70%)`,
                    border: '1px solid rgba(255,255,255,0.06)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <img
                    src={creature.icon}
                    alt={creature.name}
                    width={200}
                    height={200}
                    style={{ width: 200, height: 200, objectFit: 'contain', display: 'block' }}
                  />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <p
                    style={{
                      margin: 0,
                      fontSize: 11,
                      letterSpacing: '0.18em',
                      textTransform: 'uppercase',
                      color: creature.accent,
                    }}
                  >
                    {creature.role}
                  </p>
                  <h2 style={{ margin: '4px 0 8px', fontSize: 26, fontWeight: 700 }}>
                    {creature.name}
                  </h2>
                  <p style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.5, color: '#c4cbe4' }}>
                    {creature.description}
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {creature.traits.map((trait) => (
                      <span
                        key={trait}
                        style={{
                          fontSize: 10.5,
                          padding: '4px 9px',
                          borderRadius: 999,
                          background: 'rgba(255,255,255,0.07)',
                          border: '1px solid rgba(255,255,255,0.08)',
                          color: '#ffd9d4',
                        }}
                      >
                        {trait}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ marginTop: 18, display: 'grid', gap: 8 }}>
                {Object.entries(creature.stats).map(([stat, value]) => (
                  <div
                    key={stat}
                    style={{ display: 'grid', gridTemplateColumns: '104px 1fr 32px', gap: 10, alignItems: 'center' }}
                  >
                    <span style={{ fontSize: 11.5, color: '#aeb7d4' }}>{stat}</span>
                    <span
                      style={{
                        height: 8,
                        borderRadius: 999,
                        background: 'rgba(255,255,255,0.08)',
                        overflow: 'hidden',
                        display: 'block',
                      }}
                    >
                      <span
                        style={{
                          display: 'block',
                          height: '100%',
                          width: `${value}%`,
                          borderRadius: 999,
                          background: `linear-gradient(90deg, #ff9494 0%, ${creature.accent} 100%)`,
                        }}
                      />
                    </span>
                    <span style={{ fontSize: 11, color: '#dfe4f8', textAlign: 'right' }}>{value}</span>
                  </div>
                ))}
              </div>

              <div
                style={{
                  marginTop: 18,
                  paddingTop: 14,
                  borderTop: '1px solid rgba(255,255,255,0.07)',
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: 22,
                  flexWrap: 'wrap',
                }}
              >
                {sizes.map((size) => (
                  <div key={size.px} style={{ textAlign: 'center' }}>
                    <div
                      style={{
                        width: size.px,
                        height: size.px,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'rgba(8,11,22,0.55)',
                        borderRadius: 14,
                        border: '1px solid rgba(255,255,255,0.05)',
                      }}
                    >
                      <img
                        src={creature.icon}
                        alt={`${creature.name} at ${size.px}px`}
                        style={{
                          width: size.px - 8,
                          height: size.px - 8,
                          objectFit: 'contain',
                          display: 'block',
                        }}
                      />
                    </div>
                    <span style={{ fontSize: 10, color: '#8f99b8', display: 'block', marginTop: 4 }}>
                      {size.label}
                    </span>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
