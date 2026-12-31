'use client';

/**
 * CompanionSprite — pixel companion with an optional colour wash and hat.
 * Used on profile, Loobrary and settings. The map keeps its own markers.
 */
import React from 'react';
import {
  companionColorFilter,
  lookForCompanion,
  type CompanionLookMap,
} from '@/lib/companionLook';
import './CompanionSprite.css';

interface CompanionSpriteProps {
  src: string;
  name: string;
  companionId?: string | null;
  looks?: CompanionLookMap | null;
  size?: number;
  className?: string;
}

function HatMark({ hat }: { hat: string }) {
  if (hat === 'none') return null;
  return (
    <span className={`companion-sprite-hat companion-sprite-hat--${hat}`} aria-hidden="true">
      {hat === 'cap' && (
        <svg viewBox="0 0 32 18">
          <path d="M4 12c2-7 22-7 24 0v2H4z" fill="#ff8a94" />
          <path d="M2 13h28v3H2z" fill="#1a1014" />
        </svg>
      )}
      {hat === 'beanie' && (
        <svg viewBox="0 0 32 18">
          <path d="M6 13c1-8 19-8 20 0v3H6z" fill="#7aa2ff" />
          <circle cx="16" cy="4" r="2.2" fill="#ffd2bd" />
        </svg>
      )}
      {hat === 'party' && (
        <svg viewBox="0 0 32 20">
          <path d="M16 1 26 18H6z" fill="#ffc857" />
          <circle cx="16" cy="1.8" r="1.6" fill="#ff8a94" />
        </svg>
      )}
      {hat === 'crown' && (
        <svg viewBox="0 0 32 16">
          <path d="M3 13 6 4l6 6 4-8 4 8 6-6 3 9z" fill="#ffc857" />
        </svg>
      )}
      {hat === 'bow' && (
        <svg viewBox="0 0 32 14">
          <path d="M4 7c4-6 8-6 12 0-4 6-8 6-12 0z" fill="#ff9a9e" />
          <path d="M28 7c-4-6-8-6-12 0 4 6 8 6 12 0z" fill="#ff9a9e" />
          <circle cx="16" cy="7" r="2.2" fill="#ffd2bd" />
        </svg>
      )}
    </span>
  );
}

export default function CompanionSprite({
  src,
  name,
  companionId,
  looks,
  size = 44,
  className,
}: CompanionSpriteProps) {
  const look = lookForCompanion(looks, companionId);
  const filter = companionColorFilter(look);
  return (
    <span
      className={`companion-sprite ${className || ''}`.trim()}
      style={{ width: size, height: size }}
    >
      <HatMark hat={look.hat} />
      <img
        src={src}
        alt=""
        className="companion-sprite-img"
        style={filter ? { filter } : undefined}
        draggable={false}
      />
      <span className="companion-sprite-sr">{name}</span>
    </span>
  );
}
