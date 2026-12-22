"use client";

/**
 * AvatarFigure — the little street-level explorer that stands on the 3D map
 * (and beside their companion in the profile / customizer).
 *
 * Pure inline SVG: no images to load, crisp at any size, and the same markup
 * is reused inside MapLibre marker elements via `avatarFigureMarkup`.
 */
import React from "react";
import { AvatarConfig, avatarFigureMarkup, normalizeAvatar } from "@/lib/avatar";
import "./AvatarFigure.css";

interface AvatarFigureProps {
  avatar: AvatarConfig | null | undefined;
  /** Rendered width in px (height follows the 120x168 viewBox). */
  size?: number;
  className?: string;
  label?: string;
}

export default function AvatarFigure({
  avatar,
  size = 96,
  className = "",
  label = "Your avatar",
}: AvatarFigureProps) {
  const html = avatarFigureMarkup(normalizeAvatar(avatar), label);
  return (
    <span
      className={`avatar-figure ${className}`.trim()}
      style={{ width: size, height: Math.round(size * 1.4) }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
