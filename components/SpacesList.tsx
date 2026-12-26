"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FaMapMarkerAlt, FaUsers } from 'react-icons/fa';
import { urlForMapPlace, urlForPlace } from '../lib/viewPaths';
import {
  buildSpaceCards,
  spaceTypeLabel,
  type LatLng,
  type SpaceLike,
} from '../lib/loobrary/spaces';
import './SpacesList.css';

export type SpacesListProps = {
  spaces: SpaceLike[];
  loading: boolean;
  /** True for a signed-in person who may leave a space they are in. */
  canLeave: boolean;
  /** Whether the viewer already belongs to this space. */
  isMember: (space: any) => boolean;
  /** Disabled while this space's join or leave is in flight. */
  busy: string | null;
  /** Join is only possible once the Loobrary agent is ready. */
  canJoin: boolean;
  onJoin: (space: any) => void;
  onLeave: (space: any) => void;
};

const EMPTY = 'No spaces yet. Create one and it will show up here, near or far.';

/** One line of description, never a paragraph. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Spaces: every Loobricate, near and far, as cards.
 *
 * The list never asks for a location. If the browser has already granted
 * location to this site, the last known fix is read quietly so cards can show
 * a distance and the nearest first; otherwise the list is by name.
 */
export const SpacesList: React.FC<SpacesListProps> = ({
  spaces,
  loading,
  canLeave,
  isMember,
  busy,
  canJoin,
  onJoin,
  onLeave,
}) => {
  const [origin, setOrigin] = useState<LatLng | null>(null);

  useEffect(() => {
    let cancelled = false;
    const readKnownPosition = async () => {
      try {
        const perms = typeof navigator !== 'undefined' ? navigator.permissions : undefined;
        if (!perms?.query || !navigator.geolocation) return;
        const status = await perms.query({ name: 'geolocation' as PermissionName });
        if (status.state !== 'granted') return;
        // Already granted: this call returns a fix without a prompt.
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (cancelled) return;
            setOrigin({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
          },
          () => {
            /* no fix: the list stays by name */
          },
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
        );
      } catch {
        /* no permission API: the list stays by name */
      }
    };
    readKnownPosition();
    return () => {
      cancelled = true;
    };
  }, []);

  const cards = useMemo(() => buildSpaceCards(spaces, origin), [spaces, origin]);

  if (loading) {
    return <div className="loobrary-empty">Loading spaces…</div>;
  }

  if (cards.length === 0) {
    return (
      <div className="loobrary-empty" data-testid="spaces-empty">
        <span>{EMPTY}</span>
      </div>
    );
  }

  return (
    <ul className="spaces-grid" data-testid="spaces-list">
      {cards.map(({ space, meta, inCity }) => {
        const member = Boolean(isMember(space));
        const joining = busy === `join-${space.id}`;
        const description = space.description ? oneLine(space.description) : '';
        return (
          <li
            key={space.id}
            className="space-card"
            data-testid="space-card"
            data-space-id={space.id}
          >
            <span
              className={`space-card__icon ${space.profilePhoto ? 'has-photo' : ''}`}
              aria-hidden="true"
            >
              {space.profilePhoto ? (
                <img src={space.profilePhoto} alt="" loading="lazy" />
              ) : (
                <FaUsers />
              )}
            </span>

            <div className="space-card__body">
              <div className="space-card__head">
                <h3 className="space-card__name">
                  <Link href={urlForPlace(space.id)} className="space-card__link">
                    {space.name}
                  </Link>
                  {member ? (
                    <span className="loobrary-community-badge">You&rsquo;re in</span>
                  ) : null}
                </h3>
                <p className="space-card__meta">
                  <span className="space-card__type">{spaceTypeLabel(space.type)}</span>
                  {meta ? <span className="space-card__place"> · {meta}</span> : null}
                </p>
                {description ? (
                  <p className="space-card__desc" title={description}>
                    {description}
                  </p>
                ) : null}
              </div>

              <div className="space-card__actions">
                {!member ? (
                  <button
                    type="button"
                    className="loobrary-btn loobrary-btn-secondary"
                    onClick={() => onJoin(space)}
                    disabled={!canJoin || joining || space.joinPolicy === 'invite'}
                    title={
                      space.joinPolicy === 'invite'
                        ? 'An admin of this space has to add you first.'
                        : undefined
                    }
                  >
                    {joining ? 'Joining…' : space.joinPolicy === 'invite' ? 'Invite only' : 'Join'}
                  </button>
                ) : canLeave ? (
                  <button
                    type="button"
                    className="loobrary-btn loobrary-btn-ghost"
                    onClick={() => onLeave(space)}
                    disabled={joining}
                    title="Leave this space"
                  >
                    {joining ? 'Leaving…' : 'Leave'}
                  </button>
                ) : null}
                {inCity ? (
                  <a
                    className="loobrary-btn loobrary-btn-ghost space-card__map"
                    href={urlForMapPlace(space.id)}
                  >
                    <FaMapMarkerAlt aria-hidden="true" /> Show on the map
                  </a>
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
};

export default SpacesList;
