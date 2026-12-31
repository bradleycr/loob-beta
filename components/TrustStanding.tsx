'use client';

/**
 * TrustStanding — personal trust plus the walking companion's level.
 * Shown on the Loobrary strip and at the top of Profile.
 */
import React from 'react';
import CompanionSprite from './CompanionSprite';
import type { CompanionLookMap } from '@/lib/companionLook';
import './TrustStanding.css';

export interface TrustStandingLevel {
  level: number;
  title: string;
  progress: number;
  xpToNext: number | null;
  nextTitle: string | null;
}

export interface TrustStandingCompanion {
  companionId: string;
  name: string;
  xp: number;
  level: TrustStandingLevel;
}

export interface TrustStandingData {
  xp: number;
  level: TrustStandingLevel;
  totals?: {
    loansGiven?: number;
    loansTaken?: number;
    completedLoans?: number;
    vouchesReceived?: number;
  };
  companions?: TrustStandingCompanion[];
  companionFeedXp?: number;
}

interface TrustStandingProps {
  personName: string;
  trust: TrustStandingData | null;
  companion?: { id: string; name: string; icon: string } | null;
  looks?: CompanionLookMap | null;
  compact?: boolean;
  pending?: boolean;
}

function levelLine(level: TrustStandingLevel, xp: number): string {
  const next =
    level.xpToNext != null && level.nextTitle
      ? ` · ${level.xpToNext} XP to ${level.nextTitle}`
      : '';
  return `Level ${level.level} · ${level.title} · ${xp} XP${next}`;
}

export default function TrustStanding({
  personName,
  trust,
  companion,
  looks,
  compact = false,
  pending = false,
}: TrustStandingProps) {
  const walking =
    (companion && trust?.companions?.find((row) => row.companionId === companion.id)) ||
    trust?.companions?.[0] ||
    null;
  const given = trust?.totals?.loansGiven ?? 0;
  const taken = trust?.totals?.loansTaken ?? 0;

  return (
    <div className={`trust-standing ${compact ? 'trust-standing--compact' : ''}`}>
      <div className="trust-standing-person">
        <span className="trust-standing-kicker">{personName}</span>
        <span className="trust-standing-level">
          {pending
            ? 'Loading trust…'
            : trust
              ? levelLine(trust.level, trust.xp)
              : 'Level 1 · Seed · 0 XP · 30 XP to Sprout'}
        </span>
        {trust ? (
          <div
            className="trust-standing-bar"
            role="progressbar"
            aria-label="Trust level progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.min(1, Math.max(0, trust.level.progress)) * 100)}
          >
            <span
              className="trust-standing-fill"
              style={{ width: `${Math.round(Math.min(1, Math.max(0, trust.level.progress)) * 100)}%` }}
            />
          </div>
        ) : null}
      </div>

      {companion ? (
        <div className="trust-standing-companion">
          <CompanionSprite
            src={companion.icon}
            name={companion.name}
            companionId={companion.id}
            looks={looks}
            size={compact ? 36 : 44}
          />
          <div>
            <span className="trust-standing-kicker">{companion.name}</span>
            <span className="trust-standing-level">
              {walking
                ? levelLine(walking.level, walking.xp)
                : 'Level 1 · Cub · 0 XP · 20 XP to Helper'}
            </span>
          </div>
        </div>
      ) : null}

      <dl className="trust-standing-counts">
        <div>
          <dt>Borrowed and returned</dt>
          <dd>{taken}</dd>
        </div>
        <div>
          <dt>Shared and returned</dt>
          <dd>{given}</dd>
        </div>
      </dl>
    </div>
  );
}
