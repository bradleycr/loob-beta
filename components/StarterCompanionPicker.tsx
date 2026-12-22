'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { CompanionIcon } from './CompanionIcon';
import {
  CREATURES,
  STARTER_COMPANIONS,
  creatureStats,
  type CompanionData,
} from '@/lib/companions';
import './StarterCompanionPicker.css';

interface StarterCompanionPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (companion: CompanionData) => void | Promise<void>;
  /** Optional extra step run after the bond saves, before closing (e.g. finish signup). */
  onEnter?: () => void | Promise<void>;
  /** The mandatory onboarding gate hides the close button and ignores Escape. */
  dismissible?: boolean;
}

type Phase = 'choose' | 'bonding' | 'bonded';

const BOND_BEATS = [
  {
    label: 'The thread',
    line: 'A thread of light reaches across the dark…',
    action: 'Reach out',
  },
  {
    label: 'The call',
    line: '{name} feels the call.',
    action: 'Hear the call',
  },
  {
    label: 'The answer',
    line: 'Something in you answers.',
    action: 'Answer back',
  },
  {
    label: 'The choice',
    line: '{name} chooses you back.',
    action: 'Seal the bond',
  },
];

const STEP_ORDER: Phase[] = ['choose', 'bonding', 'bonded'];
const STEP_LABELS = ['Choose', 'Bond', 'Walk'];

const STARS = Array.from({ length: 34 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  top: `${(i * 53 + 7) % 100}%`,
  size: 1 + ((i * 7) % 3) * 0.55,
  delay: `${(i % 9) * 0.42}s`,
  duration: `${3.8 + (i % 5) * 0.85}s`,
}));

/**
 * The one-time starter ritual.
 *
 * A new person picks exactly one of Logis, Harmoni or Ash. That bond is made once;
 * the rest of the roster stays wild until met and unlocked on the Map.
 * Rendered in a body portal because the chat panel uses CSS `contain: layout`.
 */
export const StarterCompanionPicker: React.FC<StarterCompanionPickerProps> = ({
  isOpen,
  onClose,
  onSelect,
  onEnter,
  dismissible = true,
}) => {
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<Phase>('choose');
  const [focusedId, setFocusedId] = useState<string>(STARTER_COMPANIONS[0].id);
  const [bondBeat, setBondBeat] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);

  const focused = useMemo(
    () => STARTER_COMPANIONS.find((c) => c.id === focusedId) ?? STARTER_COMPANIONS[0],
    [focusedId]
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  // Every time the ritual opens, begin cleanly at the choice.
  useEffect(() => {
    if (!isOpen) return;
    setPhase('choose');
    setFocusedId(STARTER_COMPANIONS[0].id);
    setBondBeat(0);
    setSaving(false);
    setError(null);
  }, [isOpen]);

  // Bond ritual: each beat waits for the person to read it and act. Nothing auto-advances.
  useEffect(() => {
    if (!isOpen || phase !== 'bonding') return;
    setBondBeat(0);
  }, [isOpen, phase]);

  // Lock page scroll, handle Escape, and move focus into the dialog.
  useEffect(() => {
    if (!isOpen || !mounted) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible && phase !== 'bonding' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => panelRef.current?.focus(), 50);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [isOpen, mounted, dismissible, phase, saving, onClose]);

  // Move focus to the main action when the phase or bond beat changes so keyboard flow stays obvious.
  useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => primaryRef.current?.focus({ preventScroll: true }), 80);
    return () => window.clearTimeout(t);
  }, [phase, bondBeat, isOpen]);

  if (!isOpen || !mounted) return null;

  const stats = creatureStats[focused.id];
  const statEntries = Object.entries(stats?.strengths ?? {}).slice(0, 3);
  const stillWild = CREATURES.filter((c) => c.id !== focused.id);
  const stepIndex = STEP_ORDER.indexOf(phase);
  const bondBeatIndex = Math.min(bondBeat, BOND_BEATS.length - 1);
  const currentBeat = BOND_BEATS[bondBeatIndex];
  const isLastBeat = bondBeatIndex === BOND_BEATS.length - 1;
  const bondCopy = (line: string) => line.replace('{name}', focused.name);
  const style = {
    '--accent': focused.accent,
    '--accent-soft': `${focused.accent}33`,
    '--accent-faint': `${focused.accent}14`,
  } as React.CSSProperties;

  const choose = (companionId: string) => {
    setError(null);
    setFocusedId(companionId);
  };

  const onDeckKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const index = STARTER_COMPANIONS.findIndex((c) => c.id === focusedId);
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const next = STARTER_COMPANIONS[(index + delta + STARTER_COMPANIONS.length) % STARTER_COMPANIONS.length];
    if (!next) return;
    choose(next.id);
    // Move DOM focus with the selection so screen readers announce the new radio.
    const nextEl = panelRef.current?.querySelector<HTMLElement>(
      `[data-starter-id="${next.id}"]`
    );
    nextEl?.focus();
  };

  const handleEnter = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSelect(focused);
      if (onEnter) await onEnter();
      onClose();
    } catch (err) {
      console.error('StarterCompanionPicker: failed to save the bond', err);
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'The bond did not take. Please try once more.'
      );
      setSaving(false);
    }
  };

  const transition = reducedMotion ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const };

  return createPortal(
    <div
      className="starter-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Choose your first companion"
      data-testid="starter-picker"
    >
      <div
        className="starter-panel"
        style={style}
        tabIndex={-1}
        ref={panelRef}
        data-phase={phase}
      >
        <div className="starter-aurora" aria-hidden="true" />
        <div className="starter-stars" aria-hidden="true">
          {STARS.map((s, i) => (
            <span
              key={i}
              className="starter-star"
              style={{
                left: s.left,
                top: s.top,
                width: s.size,
                height: s.size,
                animationDelay: s.delay,
                animationDuration: s.duration,
              }}
            />
          ))}
        </div>

        <header className="starter-head">
          <div className="starter-brand">
            <span className="starter-brand-mark" aria-hidden="true">✦</span>
            <span className="starter-brand-name">Loob</span>
            <span className="starter-brand-sep" aria-hidden="true">/</span>
            <span className="starter-kicker">The first bond</span>
          </div>

          <ol className="starter-steps" aria-label="Onboarding progress">
            {STEP_LABELS.map((label, i) => (
              <li
                key={label}
                className={`starter-step ${i === stepIndex ? 'is-current' : ''} ${i < stepIndex ? 'is-done' : ''}`}
                aria-current={i === stepIndex ? 'step' : undefined}
              >
                <span className="starter-step-dot" aria-hidden="true">
                  {i < stepIndex ? '✓' : i + 1}
                </span>
                <span className="starter-step-label">{label}</span>
              </li>
            ))}
          </ol>

          {dismissible && (
            <button
              type="button"
              className="starter-close"
              onClick={onClose}
              disabled={phase === 'bonding' || saving}
              aria-label="Close companion choice"
            >
              ✕
            </button>
          )}
        </header>

        <div className="starter-body">
          <>
            {phase === 'choose' && (
              <motion.div
                key="choose"
                className="starter-choose"
                initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={transition}
              >
                <div className="starter-heading">
                  <p className="starter-eyebrow">One choice · yours for the road</p>
                  <h2 className="starter-title">Choose the one who walks with you.</h2>
                  <p className="starter-lede">
                    This first bond is made once. The rest of the circle starts wild —
                    get close to them on the Map to unlock them later.
                  </p>
                </div>

                <div
                  className="starter-deck"
                  role="radiogroup"
                  aria-label="Choose your starter companion"
                  onKeyDown={onDeckKeyDown}
                >
                  <div className="starter-deck-halo" aria-hidden="true" />
                  {STARTER_COMPANIONS.map((companion, i) => {
                    const selected = companion.id === focused.id;
                    return (
                      <button
                        key={companion.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        tabIndex={selected ? 0 : -1}
                        data-starter-id={companion.id}
                        onClick={() => choose(companion.id)}
                        className={`starter-card ${selected ? 'is-selected' : ''}`}
                        style={{ '--card-accent': companion.accent } as React.CSSProperties}
                      >
                        <span className="starter-card-glow" aria-hidden="true" />
                        <span className="starter-card-top">
                          <span className="starter-card-index">0{i + 1}</span>
                          <span className="starter-card-mark" aria-hidden="true">
                            {selected ? '✦' : ''}
                          </span>
                        </span>
                        <span className="starter-card-art">
                          <span className="starter-card-art-halo" aria-hidden="true" />
                          <CompanionIcon
                            icon={companion.icon}
                            name={companion.name}
                            className="starter-card-img"
                          />
                        </span>
                        <span className="starter-card-copy">
                          <span className="starter-card-name">{companion.name}</span>
                          <span className="starter-card-role">{companion.role}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <motion.section
                  key={focused.id}
                  className="starter-detail"
                  initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={transition}
                  aria-live="polite"
                >
                  <div className="starter-detail-copy">
                    <p className="starter-role">{focused.role}</p>
                    <h3 className="starter-name">{focused.name}</h3>
                    <p className="starter-desc">{focused.description}</p>
                    <div className="starter-traits">
                      {focused.traits.map((trait) => (
                        <span key={trait} className="starter-trait">
                          {trait}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="starter-detail-side">
                    {stats && (
                      <div className="starter-stats">
                        {statEntries.map(([label, value], i) => (
                          <div key={label} className="starter-stat">
                            <span className="starter-stat-label">{label}</span>
                            <span className="starter-stat-track">
                              <motion.span
                                className="starter-stat-fill"
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: value / 100 }}
                                style={{ transformOrigin: 'left center' }}
                                transition={{
                                  duration: reducedMotion ? 0 : 0.55,
                                  delay: reducedMotion ? 0 : 0.06 + i * 0.06,
                                  ease: 'easeOut',
                                }}
                              />
                            </span>
                            <span className="starter-stat-value">{value}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {stats?.elements?.length ? (
                      <p className="starter-affinity">
                        <span>Affinity</span> {stats.elements.join(' · ')}
                      </p>
                    ) : null}
                    <p className="starter-try">
                      <span>Start with</span> “{focused.prompts[0]}”
                    </p>
                  </div>
                </motion.section>

                <footer className="starter-foot">
                  <p className="starter-foot-note">
                    One starter now. Five more companions are still wild.
                    <span className="starter-key-hint"> Use ← → to preview.</span>
                  </p>
                  <button
                    type="button"
                    ref={primaryRef}
                    className="starter-primary"
                    data-testid="choose-starter-button"
                    onClick={() => {
                      setError(null);
                      setPhase('bonding');
                    }}
                  >
                    <span>Bond with {focused.name}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </footer>
              </motion.div>
            )}

            {phase === 'bonding' && (
              <motion.div
                key="bonding"
                className="starter-bonding"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: reducedMotion ? 0 : 0.22 }}
                aria-live="polite"
                data-testid="bonding-ritual"
              >
                <div className="starter-bond-visual">
                  <span className="starter-ring starter-ring--outer" aria-hidden="true" />
                  <span className="starter-ring starter-ring--mid" aria-hidden="true" />
                  <span className="starter-ring starter-ring--inner" aria-hidden="true" />
                  <span className="starter-bond-glow" aria-hidden="true" />
                  <motion.div
                    className="starter-bond-creature"
                    initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.72 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: reducedMotion ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <CompanionIcon icon={focused.icon} name={focused.name} />
                  </motion.div>
                  <div className="starter-bond-sparks" aria-hidden="true">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <motion.span
                        key={`${bondBeatIndex}-${i}`}
                        className="starter-bond-spark"
                        initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
                        animate={
                          reducedMotion
                            ? { opacity: 0 }
                            : {
                                opacity: [0, 1, 0],
                                scale: [0, 1, 0],
                                x: Math.cos((i / 8) * Math.PI * 2 + bondBeatIndex * 0.55) * 132,
                                y: Math.sin((i / 8) * Math.PI * 2 + bondBeatIndex * 0.55) * 132,
                              }
                        }
                        transition={{ duration: 1.5, delay: 0.12 + i * 0.07 }}
                      />
                    ))}
                  </div>
                </div>

                <p className="starter-bond-kicker">
                  {focused.name} · {currentBeat.label}
                </p>
                <div className="starter-bond-lines" aria-live="polite">
                  {BOND_BEATS.slice(0, bondBeatIndex).map((pastBeat) => (
                    <p key={pastBeat.line} className="starter-bond-line is-past">
                      {bondCopy(pastBeat.line)}
                    </p>
                  ))}
                  <motion.p
                    key={currentBeat.line}
                    className="starter-bond-line is-active"
                    initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reducedMotion ? 0 : 0.45 }}
                  >
                    {bondCopy(currentBeat.line)}
                  </motion.p>
                </div>

                <div
                  className="starter-bond-dots"
                  aria-label={`Bond ritual step ${bondBeatIndex + 1} of ${BOND_BEATS.length}`}
                >
                  {BOND_BEATS.map((beat, i) => (
                    <span
                      key={beat.label}
                      className={`starter-bond-dot ${i === bondBeatIndex ? 'is-current' : ''} ${i < bondBeatIndex ? 'is-done' : ''}`}
                      aria-hidden="true"
                    />
                  ))}
                </div>

                <div className="starter-bond-actions">
                  <button
                    type="button"
                    ref={primaryRef}
                    className="starter-primary starter-bond-action"
                    data-testid="bond-next-button"
                    onClick={() => {
                      if (isLastBeat) setPhase('bonded');
                      else setBondBeat((beat) => Math.min(beat + 1, BOND_BEATS.length - 1));
                    }}
                  >
                    <span>{isLastBeat ? `Seal the bond with ${focused.name}` : currentBeat.action}</span>
                    <span aria-hidden="true">{isLastBeat ? '✦' : '→'}</span>
                  </button>
                  <p className="starter-bond-note">Take your breath. This part waits for you.</p>
                </div>
              </motion.div>
            )}

            {phase === 'bonded' && (
              <motion.div
                key="bonded"
                className="starter-bonded"
                initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={transition}
              >
                <div className="starter-bonded-hero">
                  <div className="starter-halo">
                    <span className="starter-art-halo" aria-hidden="true" />
                    <CompanionIcon
                      icon={focused.icon}
                      name={focused.name}
                      className="starter-art-img starter-art-img--bonded"
                    />
                  </div>
                  <div className="starter-bonded-copy">
                    <p className="starter-eyebrow">Bonded</p>
                    <h2 className="starter-title starter-title--bonded">
                      {focused.name} walks with you.
                    </h2>
                    <p className="starter-lede starter-lede--bonded">
                      {focused.role} — {focused.traits.slice(0, 2).join(', ').toLowerCase()}.
                      Ask {focused.name} “{focused.prompts[0]}” when you’re ready.
                    </p>
                    <div className="starter-traits">
                      {focused.traits.map((trait) => (
                        <span key={trait} className="starter-trait">
                          {trait}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="starter-wild">
                  <div className="starter-wild-head">
                    <span className="starter-wild-title">Still wild</span>
                    <span className="starter-wild-count">{stillWild.length} to meet</span>
                  </div>
                  <div className="starter-wild-row">
                    {stillWild.map((companion) => (
                      <span
                        key={companion.id}
                        className="starter-wild-slot"
                        title={`${companion.name} — ${companion.unlockHint || 'find on the Map'}`}
                      >
                        <CompanionIcon icon={companion.icon} name={companion.name} />
                      </span>
                    ))}
                  </div>
                  <p>
                    <strong>Your first bond is yours to keep.</strong> Get close to the
                    others on the Map to unlock them — unlocked companions join your
                    circle, and you choose who walks with you.
                  </p>
                </div>

                <div className="starter-foot starter-foot--bonded">
                  <p className="starter-foot-note">You can switch companions later from your circle.</p>
                  <button
                    type="button"
                    ref={primaryRef}
                    className="starter-primary"
                    data-testid="enter-village-button"
                    onClick={handleEnter}
                    disabled={saving}
                  >
                    <span>{saving ? 'Saving your bond…' : 'Enter Loob'}</span>
                    {!saving && <span aria-hidden="true">→</span>}
                  </button>
                </div>
                {error && (
                  <p className="starter-error" role="alert">
                    {error}
                  </p>
                )}
              </motion.div>
            )}
          </>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default StarterCompanionPicker;
