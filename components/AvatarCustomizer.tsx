"use client";

/**
 * AvatarCustomizer — profile modal for dressing your street-level explorer.
 * Edits a local draft; nothing is persisted until "Save avatar" (setAvatar in
 * GlobalStateContext handles anonymous localStorage vs. signed-in PATCH).
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import AvatarFigure from "./AvatarFigure";
import {
  AVATAR_ACCESSORIES,
  AVATAR_BOTTOM_COLORS,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_SKIN_TONES,
  AVATAR_TOP_COLORS,
  AvatarConfig,
  AvatarOption,
  normalizeAvatar,
  randomAvatar,
} from "@/lib/avatar";
import "./AvatarCustomizer.css";

interface AvatarCustomizerProps {
  isOpen: boolean;
  avatar: AvatarConfig | null | undefined;
  companion?: { name: string; icon: string } | null;
  onClose: () => void;
  onSave: (avatar: AvatarConfig) => Promise<void>;
}

interface SwatchGroupProps {
  field: string;
  label: string;
  options: AvatarOption[];
  value: string;
  onChange: (id: string) => void;
}

function SwatchGroup({ field, label, options, value, onChange }: SwatchGroupProps) {
  return (
    <div className="avatar-customizer-group">
      <span className="avatar-customizer-label">{label}</span>
      <div className="avatar-customizer-swatches" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`avatar-customizer-swatch ${value === option.id ? "is-active" : ""}`}
            style={{ ["--swatch" as string]: option.color }}
            aria-label={option.label}
            aria-pressed={value === option.id}
            title={option.label}
            data-avatar-field={field}
            data-avatar-value={option.id}
            onClick={() => onChange(option.id)}
          />
        ))}
      </div>
    </div>
  );
}

interface ChipGroupProps {
  field: string;
  label: string;
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}

function ChipGroup({ field, label, options, value, onChange }: ChipGroupProps) {
  return (
    <div className="avatar-customizer-group">
      <span className="avatar-customizer-label">{label}</span>
      <div className="avatar-customizer-chips" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`avatar-customizer-chip ${value === option.id ? "is-active" : ""}`}
            aria-pressed={value === option.id}
            data-avatar-field={field}
            data-avatar-value={option.id}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function AvatarCustomizer({
  isOpen,
  avatar,
  companion,
  onClose,
  onSave,
}: AvatarCustomizerProps) {
  const [draft, setDraft] = useState<AvatarConfig>(() => normalizeAvatar(avatar));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const savingRef = useRef(false);
  savingRef.current = saving;

  const safeClose = useCallback(() => {
    if (!savingRef.current) onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(normalizeAvatar(avatar));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        safeClose();
      }
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
    };
  }, [isOpen, safeClose]);

  const update = useCallback(<K extends keyof AvatarConfig>(key: K, value: AvatarConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(normalizeAvatar(draft));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your avatar. Try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="avatar-customizer-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) safeClose();
      }}
    >
      <div
        className="avatar-customizer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-customizer-title"
        data-testid="avatar-customizer"
      >
        <header className="avatar-customizer-head">
          <div>
            <p className="avatar-customizer-eyebrow">Your explorer</p>
            <h2 id="avatar-customizer-title" className="avatar-customizer-title">
              Make them yours
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="avatar-customizer-close"
            onClick={safeClose}
            aria-label="Close avatar customizer"
            disabled={saving}
          >
            ✕
          </button>
        </header>

        <div className="avatar-customizer-body">
          <div className="avatar-customizer-stage">
            <span className="avatar-customizer-glow" aria-hidden="true" />
            <div className="avatar-customizer-pair">
              <span className="avatar-customizer-figure">
                <AvatarFigure avatar={draft} size={136} label="Avatar preview" />
              </span>
              {companion && (
                <span className="avatar-customizer-buddy">
                  <img src={companion.icon} alt={companion.name} />
                </span>
              )}
            </div>
            <p className="avatar-customizer-caption">
              {companion
                ? `Standing beside ${companion.name} on the 3D map`
                : "Standing on the 3D map"}
            </p>
          </div>

          <div className="avatar-customizer-options">
            <SwatchGroup
              field="skin"
              label="Skin tone"
              options={AVATAR_SKIN_TONES}
              value={draft.skin}
              onChange={(id) => update("skin", id)}
            />
            <ChipGroup
              field="hair"
              label="Hair"
              options={AVATAR_HAIR_STYLES}
              value={draft.hair}
              onChange={(id) => update("hair", id)}
            />
            <SwatchGroup
              field="hairColor"
              label="Hair colour"
              options={AVATAR_HAIR_COLORS}
              value={draft.hairColor}
              onChange={(id) => update("hairColor", id)}
            />
            <SwatchGroup
              field="top"
              label="Jacket"
              options={AVATAR_TOP_COLORS}
              value={draft.top}
              onChange={(id) => update("top", id)}
            />
            <SwatchGroup
              field="bottom"
              label="Trousers"
              options={AVATAR_BOTTOM_COLORS}
              value={draft.bottom}
              onChange={(id) => update("bottom", id)}
            />
            <ChipGroup
              field="accessory"
              label="Accessory"
              options={AVATAR_ACCESSORIES}
              value={draft.accessory}
              onChange={(id) => update("accessory", id)}
            />
          </div>
        </div>

        <footer className="avatar-customizer-foot">
          {error && (
            <p className="avatar-customizer-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="avatar-customizer-btn avatar-customizer-btn--ghost"
            onClick={() => {
              setDraft(randomAvatar());
              setError(null);
            }}
            disabled={saving}
          >
            Surprise me
          </button>
          <button
            type="button"
            className="avatar-customizer-btn avatar-customizer-btn--primary"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? "Saving…" : "Save avatar"}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}
