'use client';

import React, { Fragment, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGlobalState } from './GlobalStateContext';
import { CompanionIcon } from './CompanionIcon';
import StarterCompanionPicker from './StarterCompanionPicker';
import {
  CREATURES,
  baseLoobCompanion as sharedBaseLoob,
  defaultCompanions as sharedCompanions,
  normalizeCompanionIds,
  type CompanionData,
} from '@/lib/companions';
import './CompanionManager.css';

export interface CompanionLLMPreference {
  primary: string;
  fallback: string;
  useCase: 'general' | 'genui' | 'rag';
}

export interface Companion {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  icon: string;
  contextPath?: string;
  role?: string;
  accent?: string;
  traits?: string[];
  level?: number;
  isDiscovered?: boolean;
  discoveryLocation?: {
    lat: number;
    lng: number;
    radius: number; // meters
  };
  unlockHint?: string;
  isBaseCompanion?: boolean;
  llmPreferences?: CompanionLLMPreference;
}

// Keep these export names for existing importers; the roster lives in lib/companions.ts.
export const defaultCompanions: Companion[] = sharedCompanions as Companion[];
export const baseLoobCompanion: Companion = sharedBaseLoob as Companion;

interface CompanionManagerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (companion: Companion) => Promise<void>;
}

function resolveCompanion(value: unknown): Companion | null {
  if (!value) return null;
  if (typeof value === 'string') {
    if (value === 'base-loob') return baseLoobCompanion;
    return defaultCompanions.find((c) => c.id === value) ?? null;
  }
  if (typeof value === 'object' && 'id' in value) {
    const id = (value as { id?: unknown }).id;
    if (typeof id === 'string') {
      if (id === 'base-loob') return baseLoobCompanion;
      return defaultCompanions.find((c) => c.id === id) ?? (value as Companion);
    }
  }
  return null;
}

/**
 * Companion circle manager.
 *
 * A new person has no creature yet, so the manager opens the one-time
 * StarterCompanionPicker (pick 1 of 3). After that it becomes a normal roster:
 * unlocked companions can be switched freely, and the rest stay locked until
 * they are met on the Map and added to discoveredCompanions.
 *
 * The overlay is portalled to <body> because the Chat panel uses CSS
 * `contain: layout`, which otherwise clips `position: fixed` overlays and left
 * the old picker's title and buttons off-screen.
 */
export default function CompanionManager({ isOpen, onClose, onSelect }: CompanionManagerProps) {
  const globalState = useGlobalState();
  const {
    discoveredCompanions = [],
    activeCompanion: activeCompanionValue,
    pseudonym,
    setView,
  } = globalState;

  const [mounted, setMounted] = useState(false);
  const [selected, setSelected] = useState<Companion | null>(null);
  const [lockedHelpId, setLockedHelpId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const active = useMemo(() => resolveCompanion(activeCompanionValue), [activeCompanionValue]);
  const activeCreature = active && !active.isBaseCompanion ? active : null;

  const unlockedIds = useMemo(() => {
    const ids = new Set(normalizeCompanionIds(discoveredCompanions));
    if (activeCreature && CREATURES.some((c) => c.id === activeCreature.id)) {
      ids.add(activeCreature.id);
    }
    return ids;
  }, [discoveredCompanions, activeCreature]);

  const unlocked = useMemo(
    () => CREATURES.filter((c) => unlockedIds.has(c.id)) as Companion[],
    [unlockedIds]
  );
  const locked = useMemo(
    () => CREATURES.filter((c) => !unlockedIds.has(c.id)) as Companion[],
    [unlockedIds]
  );

  const hasUnlocked = unlocked.length > 0;

  // Reset the draft choice whenever the manager opens or the active companion changes.
  useEffect(() => {
    if (!isOpen) return;
    setSelected(activeCreature ?? unlocked[0] ?? null);
    setLockedHelpId(null);
    setError(null);
    setSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeCreature?.id]);

  // Escape + scroll lock only for the roster view; the starter picker owns its own lifecycle.
  useEffect(() => {
    if (!isOpen || !mounted || !hasUnlocked) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, mounted, hasUnlocked, saving, onClose]);

  if (!isOpen || !mounted) return null;

  const handleStarterSelected = async (companion: CompanionData) => {
    await onSelect(companion as Companion);
  };

  // First bond: no creature carries this person's circle yet.
  if (!hasUnlocked) {
    return (
      <StarterCompanionPicker
        isOpen={isOpen}
        onClose={onClose}
        onSelect={handleStarterSelected}
      />
    );
  }

  const alreadyWalking = !!selected && !!active && selected.id === active.id;
  const canConfirm = !!selected && !saving && !alreadyWalking;

  const handleConfirm = async () => {
    if (!selected || !canConfirm) return;
    setSaving(true);
    setError(null);
    try {
      await onSelect(selected);
      onClose();
    } catch (err) {
      console.error('CompanionManager: failed to switch companion', err);
      setError('That companion could not join you just now. Please try again.');
      setSaving(false);
    }
  };

  const handleFindOnMap = () => {
    onClose();
    if (typeof setView === 'function') setView('Map');
    // Also ask the HomePage shell directly: when this modal unmounts in the
    // same tick, the context update can be lost. The shell listens for
    // `loob:navigate` (see HomePage.tsx) and switches the view reliably.
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('loob:navigate', { detail: 'Map' }));
      }, 0);
    }
  };

  return createPortal(
    <div
      className="companion-manager-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Your companions"
      data-testid="companion-manager"
    >
      <div className="companion-manager-panel">
        <header className="companion-manager-head">
          <div>
            <p className="companion-manager-kicker">Companions</p>
            <h2 className="companion-manager-title">Your circle</h2>
            {pseudonym ? (
              <p className="companion-manager-welcome">Welcome back, {pseudonym}.</p>
            ) : null}
          </div>
          <button
            type="button"
            className="companion-manager-close"
            onClick={onClose}
            aria-label="Close companions"
          >
            ✕
          </button>
        </header>

        <div className="companion-manager-body">
          <p className="companion-manager-lede">
            Everyone you’ve unlocked is here. The rest are out on the Map: get within 90 m of
            one to unlock it, then pick who walks with you.
          </p>

          <section aria-labelledby="companion-unlocked-heading">
            <div className="companion-manager-section-head">
              <h3 id="companion-unlocked-heading">In your circle</h3>
              <span>
                {unlocked.length} of {CREATURES.length}
              </span>
            </div>

            <div className="companion-manager-grid">
              {unlocked.map((companion) => {
                const isSelected = selected?.id === companion.id;
                const isActive = active?.id === companion.id;
                return (
                  <button
                    key={companion.id}
                    type="button"
                    className={`companion-manager-card ${isSelected ? 'is-selected' : ''}`}
                    style={{ '--card-accent': companion.accent || '#ff9494' } as React.CSSProperties}
                    onClick={() => setSelected(companion)}
                    aria-pressed={isSelected}
                    aria-label={`Select ${companion.name}`}
                    data-companion-id={companion.id}
                  >
                    <div className="companion-manager-card-top">
                      <span className="companion-manager-card-art">
                        <CompanionIcon
                          icon={companion.icon}
                          name={companion.name}
                          className="companion-manager-card-img"
                        />
                      </span>
                      <span className="companion-manager-card-heading">
                        <span className="companion-manager-card-name">{companion.name}</span>
                        {companion.role ? (
                          <span className="companion-manager-card-role">{companion.role}</span>
                        ) : null}
                      </span>
                      {isActive ? (
                        <span className="companion-manager-active-pill">Walking with you</span>
                      ) : (
                        <span className="companion-manager-radio" aria-hidden="true">
                          {isSelected ? '●' : ''}
                        </span>
                      )}
                    </div>
                    <p className="companion-manager-card-desc">{companion.description}</p>
                    {companion.traits?.length ? (
                      <div className="companion-manager-traits">
                        {companion.traits.slice(0, 3).map((trait) => (
                          <span key={trait} className="companion-manager-trait">
                            {trait}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </section>

          {locked.length > 0 && (
            <section aria-labelledby="companion-locked-heading" className="companion-manager-locked-section">
              <div className="companion-manager-section-head">
                <h3 id="companion-locked-heading">Still wild</h3>
                <span>{locked.length} to find</span>
              </div>

              <div className="companion-manager-locked-grid">
                {locked.map((companion) => {
                  const helpOpen = lockedHelpId === companion.id;
                  return (
                    <Fragment key={companion.id}>
                    <div
                      className={`companion-manager-locked-card ${helpOpen ? 'is-explained' : ''}`}
                      style={{ '--card-accent': companion.accent || '#ff9494' } as React.CSSProperties}
                      data-locked-id={companion.id}
                    >
                      <span className="companion-manager-locked-art" aria-hidden="true">
                        <CompanionIcon icon={companion.icon} name={companion.name} />
                      </span>
                      <span className="companion-manager-locked-copy">
                        <span className="companion-manager-locked-name">{companion.name}</span>
                        <span className="companion-manager-locked-hint">
                          {companion.unlockHint || 'Still wild, find on the Map'}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="companion-manager-locked-go"
                        onClick={() => setLockedHelpId(helpOpen ? null : companion.id)}
                        aria-expanded={helpOpen}
                        aria-controls={`companion-help-${companion.id}`}
                        aria-label={`How to find ${companion.name}`}
                      >
                        How to find
                        <span className="companion-manager-locked-caret" aria-hidden="true">
                          {helpOpen ? '▴' : '▾'}
                        </span>
                      </button>
                    </div>
                    {helpOpen ? (
                      // The answer opens directly under the companion it is about,
                      // so it never lands somewhere else in the list.
                      <div
                        className="companion-manager-locked-help"
                        role="region"
                        id={`companion-help-${companion.id}`}
                        aria-label={`How to find ${companion.name}`}
                        data-testid="locked-companion-help"
                      >
                        <p className="companion-manager-locked-help-title">
                          {companion.name} is still wild
                        </p>
                        <ol className="companion-manager-locked-steps">
                          <li>
                            Open the Map. {companion.name} is out there today, a few minutes&apos;
                            walk from where you first opened the Map.
                          </li>
                          <li>
                            Walk until you are within 90 m. That is when the pin offers Unlock
                            instead of Show.
                          </li>
                          <li>
                            Tap Unlock and {companion.name} joins your circle. Pick who walks
                            with you here, or from the companion chip on the Map.
                          </li>
                        </ol>
                        {companion.role ? (
                          <p className="companion-manager-locked-help-hint">
                            What they do: {companion.role}.
                          </p>
                        ) : null}
                        <button
                          type="button"
                          className="companion-manager-btn companion-manager-btn--primary"
                          onClick={handleFindOnMap}
                          data-testid="locked-companion-open-map"
                        >
                          Show {companion.name} on the Map
                        </button>
                      </div>
                    ) : null}
                    </Fragment>
                  );
                })}
              </div>

              <p className="companion-manager-tip">
                Wild companions unlock on the Map: walk within 90 m of one and tap Unlock. Once
                they’re in your circle, pick who walks with you.
              </p>
            </section>
          )}

          {error && (
            <p className="companion-manager-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <footer className="companion-manager-foot">
          <button type="button" className="companion-manager-btn" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="companion-manager-btn companion-manager-btn--primary"
            onClick={handleConfirm}
            disabled={!canConfirm}
            data-testid="confirm-companion-button"
          >
            {saving
              ? 'Saving…'
              : alreadyWalking
                ? `${selected?.name} is with you`
                : selected
                  ? `Walk with ${selected.name}`
                  : 'Select a companion'}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}
