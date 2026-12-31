'use client';

/**
 * CompanionCustomizer — colour and hat for one companion.
 * The map is left alone; this look shows on profile, Loobrary and settings.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CompanionSprite from './CompanionSprite';
import {
  COMPANION_LOOK_COLORS,
  COMPANION_LOOK_HATS,
  DEFAULT_COMPANION_LOOK,
  lookForCompanion,
  type CompanionLook,
  type CompanionLookMap,
} from '@/lib/companionLook';
import './CompanionCustomizer.css';

interface CompanionCustomizerProps {
  isOpen: boolean;
  companion: { id: string; name: string; icon: string } | null;
  looks: CompanionLookMap;
  onClose: () => void;
  onSave: (companionId: string, look: CompanionLook) => Promise<void>;
}

export default function CompanionCustomizer({
  isOpen,
  companion,
  looks,
  onClose,
  onSave,
}: CompanionCustomizerProps) {
  const [draft, setDraft] = useState<CompanionLook>({ ...DEFAULT_COMPANION_LOOK });
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !companion) return;
    setDraft(lookForCompanion(looks, companion.id));
  }, [isOpen, companion, looks]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    dialogRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !companion || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="companion-customizer-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="companion-customizer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="companion-customizer-title"
        tabIndex={-1}
      >
        <div className="companion-customizer-head">
          <h2 id="companion-customizer-title">Dress {companion.name}</h2>
          <button type="button" className="companion-customizer-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="companion-customizer-preview">
          <CompanionSprite
            src={companion.icon}
            name={companion.name}
            companionId={companion.id}
            looks={{ [companion.id]: draft }}
            size={96}
          />
        </div>

        <div className="companion-customizer-group">
          <span>Colour</span>
          <div className="companion-customizer-swatches" role="group" aria-label="Colour">
            {COMPANION_LOOK_COLORS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`companion-customizer-swatch ${draft.color === option.id ? 'is-active' : ''}`}
                aria-pressed={draft.color === option.id}
                onClick={() => setDraft((prev) => ({ ...prev, color: option.id }))}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="companion-customizer-group">
          <span>Hat</span>
          <div className="companion-customizer-swatches" role="group" aria-label="Hat">
            {COMPANION_LOOK_HATS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`companion-customizer-swatch ${draft.hat === option.id ? 'is-active' : ''}`}
                aria-pressed={draft.hat === option.id}
                onClick={() => setDraft((prev) => ({ ...prev, hat: option.id }))}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="companion-customizer-save"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await onSave(companion.id, draft);
              onClose();
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? 'Saving…' : 'Save look'}
        </button>
      </div>
    </div>,
    document.body
  );
}
