'use client';

import React, { useState, useEffect, useCallback } from 'react';
import './LoobricateProfile.css';
import type { LoobricateData } from '../types/loobricate';
import type { Loobricate } from './GlobalStateContext';
import { LoobricateAdminPanel } from './LoobricateAdminPanel';
import {
  FaArrowLeft,
  FaCog,
  FaCamera,
  FaMapMarkerAlt,
  FaBookOpen,
  FaUsers,
  FaGlobe,
  FaBoxOpen,
} from 'react-icons/fa';
import { useGlobalState } from './GlobalStateContext';
import { uploadImage } from '../lib/supabase/client';
import { dispatchLoobOpen } from '@/lib/deepLinks';
import { placeCoverDataUri } from '@/lib/placeCover';
import SpaceIcon from './SpaceIcon';
import { isOutOfCity } from '@/lib/map/loobricates';

// Is this space outside the viewer's city? Used only to hide "Show on the
// map" when the space is known to be far away (the map itself never draws a
// space from another city). The browser is asked only when location was
// already granted on this device, so opening a place page never pops a
// permission prompt; an unknown location leaves the button in place.
function useViewerOutOfCity(latitude?: number | null, longitude?: number | null): boolean {
  const [out, setOut] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      setOut(false);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    let asked = false;
    const ask = () => {
      if (asked || cancelled) return;
      asked = true;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (cancelled) return;
          setOut(
            isOutOfCity(
              { latitude, longitude },
              { lat: pos.coords.latitude, lng: pos.coords.longitude }
            )
          );
        },
        () => {
          // No fix: the location is unknown, so the button stays.
        },
        { maximumAge: 600000, timeout: 8000 }
      );
    };
    const perms = typeof navigator !== 'undefined' ? navigator.permissions : undefined;
    if (perms && typeof perms.query === 'function') {
      perms
        .query({ name: 'geolocation' as PermissionName })
        .then((status) => {
          if (cancelled) return;
          if (status.state === 'granted') ask();
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
    ask();
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude]);
  return out;
}

// The place page is what a person gets for unlocking a place on the map, so it
// reads like a reward card: who and what this place is, where it is, how many
// people are in, what is on its shelf, and one clear way in.

const KIND_LABEL: Record<string, string> = {
  space: 'Space',
  item: 'Thing',
  skill: 'Skill',
  service: 'Skill',
};

interface ShelfItem {
  id: string;
  title: string;
  kind?: string;
  description?: string;
  owner?: { name?: string };
  houseGear?: boolean;
}

const ProfileHeader = ({
  currentLoobricate,
  canManage,
  onPhotoUpload,
  isUploading,
}: {
  currentLoobricate: LoobricateData;
  canManage: boolean;
  onPhotoUpload: (e: React.ChangeEvent<HTMLInputElement>, type: 'profile' | 'cover') => void;
  isUploading: boolean;
}) => {
  const profileInputRef = React.useRef<HTMLInputElement>(null);
  const coverInputRef = React.useRef<HTMLInputElement>(null);
  // The badge is the space's pixel building (or a real uploaded picture);
  // Loob's automatic initials artwork never counts as an upload.
  const profilePhoto = currentLoobricate.profilePhoto || '';
  const coverPhoto = currentLoobricate.coverPhoto || '';
  const [failedCoverUrl, setFailedCoverUrl] = useState('');
  const showCoverPhoto = Boolean(coverPhoto) && failedCoverUrl !== coverPhoto;

  return (
    <div className="profile-header">
      <div className="cover-photo-section">
        {showCoverPhoto ? (
          <img
            src={coverPhoto}
            alt={`${currentLoobricate.name} cover`}
            className="cover-photo"
            onError={() => setFailedCoverUrl(coverPhoto)}
          />
        ) : (
          <div className="cover-photo-placeholder cover-photo-generated" aria-hidden="true">
            <img
              src={placeCoverDataUri({ name: currentLoobricate.name, type: currentLoobricate.type })}
              alt=""
              className="cover-generated-img"
              decoding="async"
            />
          </div>
        )}
        {canManage && (
          <>
            <div className="cover-photo-overlay">
              <button
                type="button"
                className="edit-photo-button"
                onClick={() => coverInputRef.current?.click()}
                disabled={isUploading}
              >
                <FaCamera />
                {isUploading ? 'Uploading...' : 'Change cover'}
              </button>
            </div>
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => onPhotoUpload(e, 'cover')}
              style={{ display: 'none' }}
            />
          </>
        )}

        <div className="profile-photo-wrapper">
          <div className="profile-photo">
            <SpaceIcon
              className="profile-photo-icon"
              name={currentLoobricate.name}
              type={currentLoobricate.type}
              image={profilePhoto}
              height={96}
              label={`${currentLoobricate.name} picture`}
            />
            {canManage && (
              <>
                <div className="profile-photo-overlay">
                  <button
                    type="button"
                    className="edit-photo-button"
                    onClick={() => profileInputRef.current?.click()}
                    disabled={isUploading}
                  >
                    <FaCamera />
                    {isUploading ? 'Uploading...' : 'Change picture'}
                  </button>
                </div>
                <input
                  ref={profileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => onPhotoUpload(e, 'profile')}
                  style={{ display: 'none' }}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const PeopleLine = ({ count }: { count: number }) => {
  if (!count) return <span>No one has joined yet</span>;
  return (
    <span>
      {count === 1 ? '1 person is in' : `${count} people are in`}
    </span>
  );
};

interface LoobricateProfileProps {
  loobricate: Loobricate | LoobricateData;
  onClose: () => void;
  isAdmin?: boolean;
  onUpdate?: (updatedLoobricate: LoobricateData) => void;
  isMainView?: boolean;
  /** Opens the add flow scoped to this place ("Put something on the shelf"). */
  onAddToShelf?: () => void;
  /** Older name for onAddToShelf, kept so existing callers still work. */
  onAddNew?: () => void;
  /** Opens the map with this place chosen (/map?place=ID). */
  onShowOnMap?: (id: string) => void;
}

export const LoobricateProfile: React.FC<LoobricateProfileProps> = ({
  loobricate,
  onClose,
  isAdmin = false,
  onUpdate,
  isMainView = false,
  onAddToShelf,
  onAddNew,
  onShowOnMap,
}) => {
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [currentLoobricate, setCurrentLoobricate] = useState<LoobricateData>(
    loobricate as LoobricateData
  );
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [membershipBusy, setMembershipBusy] = useState(false);
  const [joinedHere, setJoinedHere] = useState(false);
  const [shelf, setShelf] = useState<ShelfItem[]>([]);
  const [shelfLoaded, setShelfLoaded] = useState(false);

  // Escape is the second way out of the place page: the header's back arrow,
  // the Explore tab, Escape and the browser Back button all return to the map
  // on this place. While the admin panel is open, Escape belongs to the panel.
  useEffect(() => {
    if (activeModal === 'admin') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, onClose]);

  const gs = useGlobalState();
  const { userId, isAnonymous, connectedLoobricates } = gs;
  const loobricateId = String(currentLoobricate.id || (currentLoobricate as any)._id || '');
  const farFromViewer = useViewerOutOfCity(
    (currentLoobricate as LoobricateData).latitude,
    (currentLoobricate as LoobricateData).longitude
  );
  const mirror = (gs.connectedLoobricates || []).find(
    (item: any) => typeof item !== 'string' && item.id === loobricateId
  ) as any;
  const communityIdFromProps = String(
    (currentLoobricate as any).communityId ||
      (currentLoobricate as any).community?.id ||
      mirror?.communityId ||
      ''
  );
  const [resolvedCommunityId, setResolvedCommunityId] = useState('');
  const communityId = communityIdFromProps || resolvedCommunityId;
  const connected = (connectedLoobricates || []).find(
    (item): item is Loobricate => typeof item !== 'string' && item.id === loobricateId
  );
  const adminIds = (currentLoobricate.admins || []).map(String);
  const memberIds = [
    ...((currentLoobricate.members || []) as any[]).map(String),
    ...adminIds,
  ];
  const canManage =
    !isAnonymous &&
    Boolean(isAdmin || connected?.role === 'admin' || (userId && adminIds.includes(userId)));
  const isMember =
    joinedHere ||
    Boolean(
      (userId && memberIds.includes(userId)) ||
        (connected && (connected.role === 'admin' || connected.role === 'member')) ||
        (currentLoobricate as any).viewerIsMember
    );
  const canLeave = isMember && !canManage && Boolean(userId) && !isAnonymous;
  const inviteOnly = (currentLoobricate as any).joinPolicy === 'invite';
  const signedIn = Boolean(userId) && !isAnonymous;
  const addToShelf = onAddToShelf || onAddNew;

  const peopleCount =
    typeof (currentLoobricate as any).memberCount === 'number'
      ? Number((currentLoobricate as any).memberCount)
      : new Set(memberIds).size;

  // A place's shelf lives on its graph community, not on the place id. Callers
  // that only pass the place (the profile modal, older saved payloads) get the
  // community id from the server, which is where the link is kept.
  useEffect(() => {
    setResolvedCommunityId('');
    if (communityIdFromProps || !loobricateId) return;
    let cancelled = false;
    fetch(`/api/loobricates/${encodeURIComponent(loobricateId)}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((doc) => {
        if (cancelled || !doc) return;
        if (doc.communityId || doc.community?.id) {
          setResolvedCommunityId(String(doc.communityId || doc.community.id));
        }
        // The same answer carries the generated picture for places that were
        // opened from a payload without one.
        setCurrentLoobricate((prev) => {
          const next: any = { ...prev };
          if (!next.communityId && (doc.communityId || doc.community?.id)) {
            next.communityId = String(doc.communityId || doc.community.id);
          }
          if (!next.profilePhoto && doc.profilePhoto) next.profilePhoto = doc.profilePhoto;
          if (!next.coverPhoto && doc.coverPhoto) next.coverPhoto = doc.coverPhoto;
          return next as LoobricateData;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [loobricateId, communityIdFromProps]);

  // Load what is on this place's shelf, by community id.
  useEffect(() => {
    let cancelled = false;
    setShelfLoaded(false);
    if (!communityId) {
      setShelf([]);
      setShelfLoaded(true);
      return;
    }
    fetch(`/api/loobrary/resources?communityId=${encodeURIComponent(communityId)}&limit=200`, {
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : { resources: [] }))
      .then((data) => {
        if (cancelled) return;
        setShelf(Array.isArray(data?.resources) ? data.resources : []);
        setShelfLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setShelf([]);
        setShelfLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [communityId]);

  const handleUpdate = (updatedLoobricate: LoobricateData) => {
    // The admin panel already persisted the change; keep the page in sync.
    const normalized: LoobricateData = {
      ...currentLoobricate,
      ...updatedLoobricate,
      id: updatedLoobricate.id || currentLoobricate.id,
      updatedAt: updatedLoobricate.updatedAt || new Date().toISOString(),
    };
    setCurrentLoobricate(normalized);
    if (onUpdate) onUpdate(normalized);
    setActiveModal(null);
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'profile' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (!file.type.startsWith('image/')) {
        setError('Please upload an image file');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError('Image size should be less than 5MB');
        return;
      }
      setIsUploading(true);
      setError('');
      const { url, path } = await uploadImage(
        file,
        'entry-photos',
        type === 'profile' ? 'profiles' : 'covers',
        userId
      );
      const updateField =
        type === 'profile'
          ? { profilePhoto: url, profilePhotoPath: path }
          : { coverPhoto: url, coverPhotoPath: path };
      const response = await fetch(`/api/loobricates/${loobricateId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateField),
      });
      if (!response.ok) throw new Error(`Failed to update ${type} photo`);
      const updated = await response.json();
      setCurrentLoobricate(updated);
      if (onUpdate) onUpdate(updated);
    } catch (err) {
      console.error('Error uploading photo:', err);
      setError(err instanceof Error ? err.message : `Failed to upload ${type} photo`);
    } finally {
      setIsUploading(false);
    }
  };

  // Membership changes use the verified session (account id only).
  const changeMyMembership = async (action: 'add' | 'remove') => {
    if (!signedIn) {
      setError('Sign in to join this place.');
      return;
    }
    setMembershipBusy(true);
    setError('');
    setFlash('');
    try {
      const res = await fetch(`/api/loobricates/${encodeURIComponent(loobricateId)}/members`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      const members: string[] = Array.isArray(data.members) ? data.members : [];
      const admins: string[] = Array.isArray(data.admins) ? data.admins : [];
      const next = {
        ...currentLoobricate,
        members,
        admins,
        memberCount: new Set([...members, ...admins]).size,
        viewerIsMember: action === 'add',
      } as any;
      setCurrentLoobricate(next);
      setJoinedHere(action === 'add');
      if (onUpdate) onUpdate(next);
      if (Array.isArray(data.connectedLoobricates)) {
        try {
          gs.setConnectedLoobricates?.(data.connectedLoobricates as any);
        } catch {
          /* mirror only; the server row is authoritative */
        }
      }
      // Joining shows the "You're in" status in place; only leaving needs a note.
      setFlash(action === 'add' ? '' : `You left ${currentLoobricate.name}.`);
    } catch (err: any) {
      setError(err?.message || 'Could not update your membership');
    } finally {
      setMembershipBusy(false);
    }
  };

  const website =
    typeof currentLoobricate.website === 'string' ? currentLoobricate.website.trim() : '';
  const safeWebsite = /^https?:\/\//i.test(website) ? website : '';
  const websiteLabel = website.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  const addressLine = [currentLoobricate.addressLine1, currentLoobricate.city]
    .filter(Boolean)
    .join(', ');
  const peopleOnShelf = Array.from(
    new Set(shelf.map((item) => item.owner?.name).filter(Boolean) as string[])
  );

  return (
    <div className="loobricate-profile" data-testid="loobricate-profile">
      {activeModal === 'admin' ? (
        <LoobricateAdminPanel
          loobricateId={currentLoobricate.id}
          onClose={() => setActiveModal(null)}
          onUpdate={handleUpdate}
        />
      ) : (
        <div className={`loobricate-profile-content ${isMainView ? 'main-view' : ''}`}>
          <div className="loobricate-profile-container">
            {/* The way out. The page is opened from the map card, from the
                Loobrary and from links; whichever way you came in, a 44 px
                back control sits at the top of the page (sticky, so it stays
                with you as the shelf scrolls) and calls onClose. Escape does
                the same. walkthrough-3 section A: the map-opened page had no
                way out at all. */}
            {onClose && (
              <div className="place-exit-bar">
                <button
                  type="button"
                  className="place-exit-button"
                  onClick={onClose}
                  aria-label={isMainView ? 'Back to the map' : 'Close place'}
                  data-testid="place-back-button"
                >
                  <FaArrowLeft aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="profile-header-section">
              <ProfileHeader
                currentLoobricate={currentLoobricate}
                canManage={canManage}
                onPhotoUpload={handlePhotoUpload}
                isUploading={isUploading}
              />
            </div>

            <main className="main-content place-page">
              <div className="loobricate-header">
                <p className="place-eyebrow">Place on the map</p>
                <h1 className="place-name">{currentLoobricate.name}</h1>
                {currentLoobricate.description ? (
                  <p className="place-about">{currentLoobricate.description}</p>
                ) : null}
                {currentLoobricate.unclaimed === true && (
                  <p className="place-unclaimed">Added by Loob, not yet claimed</p>
                )}
              </div>

              <div className="place-actions">
                {isMember ? (
                  <>
                    {onShowOnMap && loobricateId && !farFromViewer && (
                      <button
                        type="button"
                        className="place-btn place-btn-primary"
                        onClick={() => onShowOnMap(loobricateId)}
                      >
                        <FaMapMarkerAlt aria-hidden="true" /> Show on the map
                      </button>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        className="place-btn place-btn-quiet"
                        onClick={() => setActiveModal('admin')}
                        data-testid="manage-loobricate-button"
                      >
                        <FaCog aria-hidden="true" /> Manage Loobricate
                      </button>
                    )}
                    <span className="place-status">
                      <span className="place-youre-in" data-testid="place-youre-in">
                        You&rsquo;re in
                      </span>
                      {canLeave && (
                        <button
                          type="button"
                          className="place-btn place-btn-text"
                          onClick={() => changeMyMembership('remove')}
                          disabled={membershipBusy}
                        >
                          {membershipBusy ? 'Leaving…' : 'Leave'}
                        </button>
                      )}
                    </span>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="place-btn place-btn-primary"
                      onClick={() => changeMyMembership('add')}
                      disabled={membershipBusy || inviteOnly || !signedIn}
                      title={
                        inviteOnly
                          ? 'An admin of this place has to add you first.'
                          : !signedIn
                            ? 'Sign in to join this place.'
                            : undefined
                      }
                    >
                      {membershipBusy
                        ? 'Joining…'
                        : inviteOnly
                          ? 'Invite only'
                          : `Join ${currentLoobricate.name}`}
                    </button>
                    {onShowOnMap && loobricateId && !farFromViewer && (
                      <button
                        type="button"
                        className="place-btn place-btn-quiet"
                        onClick={() => onShowOnMap(loobricateId)}
                      >
                        <FaMapMarkerAlt aria-hidden="true" /> Show on the map
                      </button>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        className="place-btn place-btn-quiet"
                        onClick={() => setActiveModal('admin')}
                        data-testid="manage-loobricate-button"
                      >
                        <FaCog aria-hidden="true" /> Manage Loobricate
                      </button>
                    )}
                  </>
                )}
              </div>

              {error ? (
                <p className="place-error" role="alert">
                  {error}
                </p>
              ) : null}
              {flash ? (
                <p className="place-flash" role="status">
                  {flash}
                </p>
              ) : null}

              <dl className="place-facts">
                <div className="place-fact">
                  <dt>
                    <FaUsers aria-hidden="true" /> Who is in
                  </dt>
                  <dd>
                    <PeopleLine count={peopleCount} />
                  </dd>
                </div>
                {addressLine ? (
                  <div className="place-fact">
                    <dt>
                      <FaMapMarkerAlt aria-hidden="true" /> Address
                    </dt>
                    <dd>{addressLine}</dd>
                  </div>
                ) : null}
                {website ? (
                  <div className="place-fact">
                    <dt>
                      <FaGlobe aria-hidden="true" /> Website
                    </dt>
                    <dd>
                      {safeWebsite ? (
                        <a
                          className="info-link"
                          href={safeWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {websiteLabel}
                        </a>
                      ) : (
                        websiteLabel
                      )}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <section className="place-shelf" aria-labelledby="place-shelf-title">
                <div className="place-shelf-head">
                  <h2 id="place-shelf-title">
                    <FaBookOpen aria-hidden="true" /> On the shelf
                  </h2>
                  {isMember && addToShelf && shelf.length > 0 ? (
                    <button
                      type="button"
                      className="place-btn place-btn-quiet"
                      onClick={addToShelf}
                    >
                      Put something on the shelf
                    </button>
                  ) : null}
                </div>

                {!shelfLoaded ? (
                  <p className="place-shelf-loading">Looking at the shelf…</p>
                ) : shelf.length === 0 ? (
                  <div className="place-shelf-empty">
                    <span className="place-shelf-empty-icon" aria-hidden="true">
                      <FaBoxOpen />
                    </span>
                    <div className="place-shelf-empty-copy">
                      <p className="place-shelf-empty-title">Nothing on the shelf yet</p>
                      <p className="place-shelf-empty-hint">
                        A long table, a spare projector, a skill someone can teach. Anything
                        people here could lend can live on this shelf.
                      </p>
                    </div>
                    {isMember && addToShelf ? (
                      <button
                        type="button"
                        className="place-btn place-btn-soft"
                        onClick={addToShelf}
                      >
                        Put something on the shelf
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <>
                    <ul className="place-shelf-list">
                      {shelf.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            className="place-shelf-item"
                            onClick={() => dispatchLoobOpen({ kind: 'resource', id: item.id })}
                          >
                            <span className="place-shelf-kind">
                              {KIND_LABEL[String(item.kind || '').toLowerCase()] || 'Thing'}
                            </span>
                            <span className="place-shelf-title">{item.title}</span>
                            {item.owner?.name ? (
                              <span className="place-shelf-owner">From {item.owner.name}</span>
                            ) : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {peopleOnShelf.length > 0 ? (
                      <p className="place-shelf-people">
                        People with things on the shelf: {peopleOnShelf.join(', ')}
                      </p>
                    ) : null}
                  </>
                )}
              </section>
            </main>
          </div>
        </div>
      )}
    </div>
  );
};
