import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CompanionSelection } from '@/components/CompanionSelection';
import { CREATURES, creatureStats, defaultCompanions } from '@/lib/companions';

// framer-motion stub: any tag (motion.div, motion.span, motion.button, …) renders
// as its plain element with animation-only props stripped. A cache keeps the
// component identity stable across renders.
jest.mock('framer-motion', () => {
  const React = require('react');
  const actual = jest.requireActual('framer-motion');
  const cache: Record<string, any> = {};
  const motion = new Proxy(
    {},
    {
      get: (_t, tag: string) => {
        if (!cache[tag]) {
          const C = ({
            children,
            initial,
            animate,
            exit,
            transition,
            whileHover,
            whileTap,
            whileInView,
            whileFocus,
            viewport,
            variants,
            layout,
            layoutId,
            ...rest
          }: any) => React.createElement(tag, rest, children);
          C.displayName = `motion.${tag}`;
          cache[tag] = C;
        }
        return cache[tag];
      },
    }
  );
  return {
    ...actual,
    motion,
    AnimatePresence: ({ children }: any) => <>{children}</>,
    useReducedMotion: () => false,
  };
});

jest.mock('@/components/GlobalStateContext', () => ({
  useGlobalState: jest.fn(() => ({
    userId: null,
    isAnonymous: true,
    activeCompanion: null,
    discoveredCompanions: [],
    setUserState: jest.fn(),
  })),
  GlobalStateProvider: ({ children }: any) => <div>{children}</div>,
}));

jest.setTimeout(30000); // the dialog types ~20ms/char

const mockOnSelect = jest.fn();
const mockOnClose = jest.fn();

const renderSelection = () =>
  render(<CompanionSelection isOpen={true} onClose={mockOnClose} onSelect={mockOnSelect} />);

const openSelectionPhase = async () => {
  renderSelection();
  fireEvent.click(await screen.findByText(/Begin Your Journey/i));
  await waitFor(() => expect(document.querySelectorAll('.companion-card').length).toBe(6), {
    timeout: 10000,
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

describe('CompanionSelection', () => {
  test('intro phase types the opening and offers Begin Your Journey', async () => {
    renderSelection();
    expect(screen.getByText(/Begin Your Journey/i)).toBeInTheDocument();
    await waitFor(
      () => {
        expect(document.querySelector('.dialog-text')?.textContent).toMatch(/Welcome, traveler!/i);
      },
      { timeout: 10000 }
    );
  });

  test('selection phase renders all six bespoke creatures from the shared roster', async () => {
    await openSelectionPhase();

    const cards = Array.from(document.querySelectorAll('.companion-card'));
    expect(cards).toHaveLength(6);

    // Identify the creatures by what actually rendered, not by copy strings.
    const srcs = Array.from(document.querySelectorAll('img[src^="/creatures/"]'))
      .map((img) => img.getAttribute('src') || '')
      .filter((src) => src.startsWith('/creatures/'));
    const renderedIds = Array.from(
      new Set(srcs.map((s) => (s.split('/').pop() || '').replace(/\.(svg|png)$/, '')))
    ).sort();

    expect(srcs.length).toBeGreaterThanOrEqual(6);
    expect(renderedIds).toEqual(CREATURES.map((c) => c.id).sort());
    expect(renderedIds).toHaveLength(6);

    cards.forEach((card, i) => {
      expect(within(card as HTMLElement).getByText(CREATURES[i].name)).toBeInTheDocument();
      const img = card.querySelector('img.companion-icon-img');
      expect(img?.getAttribute('src')).toBe(CREATURES[i].icon);
    });
  });

  test('every creature has art and a stat block (no emoji fallbacks, no empty cards)', () => {
    CREATURES.forEach((c) => {
      expect(c.icon).toMatch(/^\/creatures\/pixel\/[a-z]+\.png$/);
      expect(c.accent).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(c.traits.length).toBeGreaterThan(0);
      const stats = creatureStats[c.id];
      expect(stats).toBeDefined();
      expect(Object.keys(stats.strengths).length).toBeGreaterThanOrEqual(4);
      expect(stats.elements.length).toBeGreaterThan(0);
    });
  });

  test('cards carry traits and stats from the shared roster', async () => {
    await openSelectionPhase();
    const logisCard = Array.from(document.querySelectorAll('.companion-card')).find((c) =>
      c.textContent?.includes('Logis')
    ) as HTMLElement;
    expect(within(logisCard).getByText(CREATURES[0].description)).toBeInTheDocument();
    CREATURES[0].traits.forEach((t) => {
      expect(within(logisCard).getByText(t)).toBeInTheDocument();
    });
    Object.values(creatureStats.logis.strengths).forEach((v) => {
      expect(within(logisCard).getAllByText(String(v)).length).toBeGreaterThan(0);
    });
  });

  test('selecting a companion leads to summoning', async () => {
    await openSelectionPhase();
    const firstCard = document.querySelectorAll('.companion-card')[0] as HTMLElement;
    fireEvent.click(firstCard);

    const summon = await screen.findByText(/Begin Summoning/i, {}, { timeout: 20000 });
    expect(summon).toBeInTheDocument();
    expect(document.querySelector('.selection-indicator')).not.toBeNull();
  });

  test('CompanionManager exposes the same six creatures as the selection ritual', () => {
    expect(defaultCompanions.map((c) => c.id)).toEqual(CREATURES.map((c) => c.id));
  });
});
