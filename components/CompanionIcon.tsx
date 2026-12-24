'use client';

import React from 'react';

interface CompanionIconProps {
  icon?: string | null;
  name?: string;
  /** Classes applied to the rendered img or fallback span. */
  className?: string;
  /** Text shown when no icon is available at all. */
  fallback?: string;
}

/**
 * Shared companion icon renderer.
 * Paths ("/creatures/pixel/logis.png", "/LoobLogo.png") render as an image so the
 * bespoke creature artwork and the Loob logo display everywhere; legacy emoji
 * values fall back to text so existing stored companions still work.
 */
export const CompanionIcon: React.FC<CompanionIconProps> = ({
  icon,
  name,
  className,
  fallback = '🤖',
}) => {
  const label = name || 'Companion';
  const value = icon || fallback;

  if (value.startsWith('/')) {
    return (
      <img
        src={value}
        alt={label}
        className={className ? `companion-icon-img ${className}` : 'companion-icon-img'}
        draggable={false}
      />
    );
  }

  return (
    <span className={className} role="img" aria-label={label}>
      {value}
    </span>
  );
};

export default CompanionIcon;
