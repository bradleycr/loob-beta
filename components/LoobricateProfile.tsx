'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import './LoobricateProfile.css';
import { VibeEntity } from './VibeEntity';
import type { LoobricateData } from '../types/loobricate';
import type { Loobricate } from './GlobalStateContext';
import { LoobricateAdminPanel } from './LoobricateAdminPanel';
import { FaCog, FaUserCircle, FaTimes, FaImage, FaCamera, FaMapMarkerAlt, FaUser, FaPlus } from 'react-icons/fa';
import { useGlobalState } from './GlobalStateContext';
import { uploadImage } from '../lib/supabase/client';
import { VenueProfile as OfferingProfile } from './VenueProfile';
import { Offering } from '../types/offering';
import { ListingsCards } from './ListingsCards';
import { Listing } from './ListingCard';

// Sub-components for better organization
const ProfileHeader = ({ 
  currentLoobricate, 
  isAdmin, 
  onPhotoUpload, 
  isUploading
}: { 
  currentLoobricate: LoobricateData;
  isAdmin: boolean;
  onPhotoUpload: (e: React.ChangeEvent<HTMLInputElement>, type: 'profile' | 'cover') => void;
  isUploading: boolean;
}) => {
  const profileInputRef = React.useRef<HTMLInputElement>(null);
  const coverInputRef = React.useRef<HTMLInputElement>(null);
  const monogram = (currentLoobricate.name || 'Loob')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const handleProfilePhotoClick = () => profileInputRef.current?.click();
  const handleCoverPhotoClick = () => coverInputRef.current?.click();

  return (
    <div className="profile-header">
      <div className="cover-photo-section">
        {currentLoobricate.coverPhoto ? (
          <img 
            src={currentLoobricate.coverPhoto} 
            alt={`${currentLoobricate.name} cover`}
            className="cover-photo"
          />
        ) : (
          <div className="cover-photo-placeholder cover-photo-fallback" aria-hidden="true">
            {currentLoobricate.profilePhoto ? (
              <img
                src={currentLoobricate.profilePhoto}
                alt=""
                className="cover-fallback-img"
              />
            ) : (
              <span className="cover-fallback-mark">{monogram}</span>
            )}
            <span className="cover-fallback-shade" />
          </div>
        )}
        {isAdmin && (
          <>
            <div className="cover-photo-overlay" onClick={handleCoverPhotoClick}>
              <button className="edit-photo-button">
                <FaCamera />
                {isUploading ? 'Uploading...' : 'Edit'}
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
            {currentLoobricate.profilePhoto ? (
              <img 
                src={currentLoobricate.profilePhoto} 
                alt={`${currentLoobricate.name} profile`}
                className="profile-photo-img"
                loading="lazy"
              />
            ) : (
              <div className="profile-photo-placeholder">
                <FaUserCircle />
              </div>
            )}
            {isAdmin && (
              <>
                <div className="profile-photo-overlay" onClick={handleProfilePhotoClick}>
                  <button className="edit-photo-button">
                    <FaCamera />
                    {isUploading ? 'Uploading...' : 'Edit'}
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

const VibeSection = ({ 
  currentLoobricate,
  showVibeComparison,
  onToggleComparison 
}: { 
  currentLoobricate: LoobricateData;
  showVibeComparison: boolean;
  onToggleComparison: () => void;
}) => (
  <div className="vibe-section">
    <div className="visualization-section">
      <div className={`vibe-display ${showVibeComparison ? 'comparison-mode' : ''}`}>
        <div className="vibe-entity-wrapper">
          <VibeEntity entityId={currentLoobricate.id} />
          <div className="vibe-label">Community Vibe</div>
        </div>
        {showVibeComparison && (
          <div className="vibe-entity-wrapper">
            <VibeEntity entityId={`user-${currentLoobricate.id}`} />
            <div className="vibe-label">Your Vibe</div>
          </div>
        )}
      </div>
      <button 
        className="compare-button"
        onClick={onToggleComparison}
      >
        {showVibeComparison ? 'Hide Comparison' : 'Compare Your Vibe'}
      </button>
    </div>
  </div>
);

const InfoSection = ({ currentLoobricate }: { currentLoobricate: LoobricateData }) => {
  // Public responses deliberately omit the member list, so the stat only shows
  // when the viewer is allowed to see it.
  const memberCount = Array.isArray(currentLoobricate.members)
    ? currentLoobricate.members.length
    : null;
  const website = typeof currentLoobricate.website === 'string' ? currentLoobricate.website.trim() : '';
  const safeWebsite = /^https?:\/\//i.test(website) ? website : '';
  const websiteLabel = website
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/\/$/, '');
  return (
  <div className="info-section">
    <div className="info-grid">
      {memberCount !== null && (
        <div className="info-item">
          <span className="info-label">Members</span>
          <span className="info-value">{memberCount}</span>
        </div>
      )}

      {currentLoobricate.tags && currentLoobricate.tags.length > 0 && (
        <div className="info-item">
          <span className="info-label">Tags</span>
          <div className="tags-display">
            {currentLoobricate.tags.map((tag, index) => (
              <span key={`${tag}-${index}`} className="tag">{tag}</span>
            ))}
          </div>
        </div>
      )}

      {currentLoobricate.addressLine1 && (
        <div className="info-item">
          <span className="info-label">Location</span>
          <p className="location">
            {currentLoobricate.addressLine1}
            {currentLoobricate.city && <>, {currentLoobricate.city}</>}
          </p>
        </div>
      )}

      {website && (
        <div className="info-item">
          <span className="info-label">Website</span>
          {safeWebsite ? (
            <a
              className="info-link location"
              href={safeWebsite}
              target="_blank"
              rel="noopener noreferrer"
            >
              {websiteLabel}
            </a>
          ) : (
            <p className="location">{websiteLabel}</p>
          )}
        </div>
      )}
    </div>

    {currentLoobricate.unclaimed === true && (
      <p className="info-note">Added by Loob, not yet claimed</p>
    )}
  </div>
  );
};

interface VibeData {
  id: string;
  state: any; // Replace with proper vibe state type
}

interface LoobricateProfileProps {
  loobricate: Loobricate | LoobricateData;
  onClose: () => void;
  isAdmin?: boolean;
  onUpdate?: (updatedLoobricate: LoobricateData) => void;
  isMainView?: boolean; // Add this prop to determine if it's a main view
  onAddNew?: () => void; // Opens the real add-entry flow scoped to this community
}

export const LoobricateProfile: React.FC<LoobricateProfileProps> = ({
  loobricate,
  onClose,
  isAdmin = false,
  onUpdate,
  isMainView = false, // Default to false for backward compatibility
  onAddNew
}) => {
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [currentLoobricate, setCurrentLoobricate] = useState<LoobricateData>(loobricate as LoobricateData);
  const [showVibeComparison, setShowVibeComparison] = useState(false);
  const [error, setError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isLoobricateLoading, setIsLoobricateLoading] = useState(false);
  const [selectedOffering, setSelectedOffering] = useState<Offering | null>(null);
  const profileInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  
  // Admin rights follow the signed-in Loob account: there is no separate admin
  // username/password. A creator is an admin via admins[], and the server also
  // sends role:'admin' on their connected Loobricates.
  const { userId, pseudonym, isAnonymous, connectedLoobricates } = useGlobalState();
  const loobricateId = currentLoobricate.id || (currentLoobricate as any)._id || '';
  const connected = (connectedLoobricates || []).find(
    (item): item is Loobricate =>
      typeof item !== 'string' && item.id === loobricateId
  );
  const adminKeys = [userId, pseudonym].filter(Boolean) as string[];
  const canManage = !isAnonymous && Boolean(
    isAdmin ||
    connected?.role === 'admin' ||
    adminKeys.some((key) => (currentLoobricate.admins || []).includes(key))
  );
  const handleUpdate = (updatedLoobricate: LoobricateData) => {
    // The admin panel already persisted the change to the proper plural API
    // route. Keep the profile in sync with the saved record — do not PUT again.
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

      if (file.size > 5 * 1024 * 1024) { // 5MB limit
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

      const updateField = type === 'profile' ? {
        profilePhoto: url,
        profilePhotoPath: path
      } : {
        coverPhoto: url,
        coverPhotoPath: path
      };

      const response = await fetch(`/api/loobricates/${loobricate.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updateField),
      });

      if (!response.ok) {
        throw new Error(`Failed to update ${type} photo`);
      }

      const updatedLoobricate = await response.json();
      setCurrentLoobricate(updatedLoobricate);
      if (onUpdate) {
        onUpdate(updatedLoobricate);
      }
    } catch (error) {
      console.error('Error uploading photo:', error);
      setError(error instanceof Error ? error.message : `Failed to upload ${type} photo`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleProfilePhotoClick = () => {
    if (isAdmin && !isUploading) {
      profileInputRef.current?.click();
    }
  };

  const handleCoverPhotoClick = () => {
    if (isAdmin && !isUploading) {
      coverInputRef.current?.click();
    }
  };

  // Handle listing click to show offering details
  const handleListingClick = (listing: Listing) => {
    // Create an Offering object from the Listing
    const offering: Offering = {
      _id: listing.id,
      title: listing.title,
      description: listing.description,
      offeringType: listing.type ? listing.type.toLowerCase() as 'venue' | 'gear' | 'talent' : 'gear',
      createdAt: listing.metadata.createdAt,
      // Handle the location property safely
      location: undefined, // Default to undefined
      images: listing.photos.gallery || [],
      contact: {
        whatsapp: undefined,
        telegram: undefined
      }
    };
    
    // If the listing has location data, add it to the offering
    if ('location' in listing && listing.location) {
      const loc = listing.location;
      if (typeof loc === 'object' && 'address' in loc) {
        offering.location = {
          address: loc.address || '',
          coordinates: [
            typeof loc.lon === 'number' ? loc.lon : 0,
            typeof loc.lat === 'number' ? loc.lat : 0
          ]
        };
      }
    }
    
    setSelectedOffering(offering);
  };

  return (
    <div className="loobricate-profile" data-testid="loobricate-profile">
      {isLoobricateLoading ? (
        <div className="loading-overlay">
          <div className="loading-spinner"></div>
        </div>
      ) : activeModal === 'admin' ? (
        <LoobricateAdminPanel
          loobricateId={currentLoobricate.id}
          onClose={() => setActiveModal(null)}
          onUpdate={handleUpdate}
        />
      ) : (
        <div className={`loobricate-profile-content ${isMainView ? 'main-view' : ''}`}>
          {!isMainView && (
            <button 
              className="close-button" 
              onClick={onClose}
              aria-label="Close profile"
            >
              <FaTimes />
            </button>
          )}

          {canManage && (
            <button
              className="loobricate-manage-button"
              onClick={() => setActiveModal('admin')}
              data-testid="manage-loobricate-button"
            >
              <FaCog /> Manage Loobricate
            </button>
          )}

          <div className="loobricate-profile-container">
            <div className="profile-header-section">
              <ProfileHeader 
                currentLoobricate={currentLoobricate}
                isAdmin={canManage}
                onPhotoUpload={handlePhotoUpload}
                isUploading={isUploading}
              />
            </div>

            <main className="main-content">
              <div className="loobricate-header">
                <h1 className="text-2xl md:text-3xl font-bold mb-2">
                  {currentLoobricate.name}
                </h1>
                <p className="text-gray-400">
                  {currentLoobricate.description}
                </p>
              </div>

              {/* Rest of the content sections */}
              <div className="space-y-8 mt-8">
                <InfoSection currentLoobricate={currentLoobricate} />
                <VibeSection 
                  currentLoobricate={currentLoobricate}
                  showVibeComparison={showVibeComparison}
                  onToggleComparison={() => setShowVibeComparison(!showVibeComparison)}
                />
                
                {/* Use the new ListingsCards component */}
                <ListingsCards 
                  fetchUrl={`/api/listings?loobricateId=${currentLoobricate.id}`}
                  title={`${currentLoobricate.name} Listings`}
                  onListingClick={handleListingClick}
                  emptyStateMessage={`This community doesn't have any active listings at the moment.`}
                  defaultViewMode="grid"
                  defaultItemsPerPage={6}
                  showAddNew={Boolean(onAddNew)}
                  onAddNew={onAddNew}
                />
              </div>
            </main>
          </div>
        </div>
      )}

      {selectedOffering && (
        <OfferingProfile 
          offering={selectedOffering} 
          onClose={() => setSelectedOffering(null)} 
        />
      )}
    </div>
  );
}; 