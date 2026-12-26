'use client';

// A place as a person who is not signed in sees it: the cover, the name, one
// line, the address and the website — public facts only — and one clear action
// to sign in and join, with the sign-in form right below it.
//
// The server decides whether the place may be shown at all (unknown and
// invite-only ids never reach this component: they get PlaceNotFound instead).

import React, { useState } from 'react';
import Link from 'next/link';
import AuthPanel from './AuthPanel';
import { placeCoverDataUri } from '@/lib/placeCover';
import type { SharedPlace } from '@/lib/placeShare';
import { nextPathForPlace } from '@/lib/signInReturn';
import './PublicPlace.css';

const KIND_LABELS: Record<string, string> = {
  venue: 'Venue',
  gear: 'Gear',
  talent: 'Skill',
  community: 'Community',
};

function websiteLabel(website: string): string {
  try {
    const url = new URL(website);
    const host = url.hostname.replace(/^www\./i, '');
    return host || website;
  } catch {
    return website;
  }
}

export function PublicPlace({ place }: { place: SharedPlace }) {
  const [coverFailed, setCoverFailed] = useState(false);
  const showPhoto = Boolean(place.coverPhoto) && !coverFailed;
  const coverSrc = showPhoto
    ? (place.coverPhoto as string)
    : placeCoverDataUri({ name: place.name, type: place.type });
  const next = nextPathForPlace(place.id) || undefined;
  const kind = KIND_LABELS[place.type] || KIND_LABELS.community;

  return (
    <main className="publicPlace" data-testid="public-place">
      <div className="publicPlaceInner">
        <header className="publicPlaceTop">
          <Link className="publicPlaceBrand" href="/" aria-label="Loob — open the map">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/LoobLogo.png" alt="" width={28} height={28} />
            <span>Loob</span>
          </Link>
        </header>

        <article className="publicPlaceCard">
          <div className="publicPlaceCover">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverSrc}
              alt=""
              onError={() => setCoverFailed(true)}
              data-testid="public-place-cover"
            />
          </div>
          <div className="publicPlaceBody">
            <p className="publicPlaceKind">{kind}</p>
            <h1 className="publicPlaceName" data-testid="public-place-name">{place.name}</h1>
            {place.oneLine && <p className="publicPlaceLine" data-testid="public-place-line">{place.oneLine}</p>}

            {(place.address || place.website) && (
              <dl className="publicPlaceFacts">
                {place.address && (
                  <div className="publicPlaceFact">
                    <dt>Address</dt>
                    <dd data-testid="public-place-address">{place.address}</dd>
                  </div>
                )}
                {place.website && (
                  <div className="publicPlaceFact">
                    <dt>Website</dt>
                    <dd>
                      <a
                        href={place.website}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        data-testid="public-place-website"
                      >
                        {websiteLabel(place.website)}
                      </a>
                    </dd>
                  </div>
                )}
              </dl>
            )}

            <a className="publicPlaceCta" href="#join" data-testid="public-place-cta">
              Sign in to join {place.name}
            </a>
          </div>
        </article>

        <section className="publicPlaceJoin" id="join" aria-labelledby="publicPlaceJoinTitle">
          <h2 className="publicPlaceJoinTitle" id="publicPlaceJoinTitle">Sign in to join this place</h2>
          <p className="publicPlaceJoinLede">
            Enter your email and we send you a sign-in link and a 6-digit code. You come straight back
            to {place.name}.
          </p>
          <AuthPanel next={next} />
          <p className="publicPlaceJoinFoot">
            <Link href="/">Show me the map</Link>
          </p>
        </section>
      </div>
    </main>
  );
}

/** The one page shown for an unknown or invite-only id — it never names a place. */
export function PlaceNotFound() {
  return (
    <main className="publicPlace publicPlaceMissing" data-testid="place-not-found">
      <div className="publicPlaceMissingCard">
        <h1 className="publicPlaceName">We could not find that place</h1>
        <p className="publicPlaceLine">
          The link may be broken, or the place is not open to visitors.
        </p>
        <Link className="publicPlaceCta" href="/" data-testid="place-not-found-map">
          Go to the map
        </Link>
      </div>
    </main>
  );
}
