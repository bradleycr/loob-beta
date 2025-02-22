'use client';

import React, { useState, useEffect, useCallback } from 'react';
import './LoobricateProfile.css';
import VibeEntity from './VibeEntity';
import type { LoobricateData } from '../types/loobricate';
import type { Loobricate } from './GlobalStateContext';
import LoobricateAdminPanel from './LoobricateAdminPanel';
import { FaLock, FaUserCircle, FaTimes, FaImage, FaCamera, FaMapMarkerAlt, FaUser } from 'react-icons/fa';
import { useGlobalState } from './GlobalStateContext';
import { uploadImage } from '../lib/supabase/client';
import type { Node } from './Map';
import OfferingProfile from './OfferingProfile';

// Define the Offering interface here since it's not exported from OfferingProfile
interface Offering {
  _id: string;
  title: string;
  description: string;
  offeringType: 'venue' | 'gear' | 'talent';
  location?: {
    address: string;
    coordinates: [number, number];
  };
  pseudonym?: string;
  email?: string;
  phone?: string;
  tags?: string[];
  loobricates?: string[];
  dataType?: string;
  createdAt: string;
  status?: 'available' | 'checked_out' | 'maintenance' | 'reserved';
  lastCheckedOut?: string;
  lastCheckedIn?: string;
  currentHolder?: string;
  photos?: string[];
  photoUrls?: string[];
  images: string[];
  contact?: {
    whatsapp?: string;
    telegram?: string;
  };
  [key: string]: any;
}

interface Listing {
  id: string;
  title: string;
  description: string;
  type: string;
  photos: {
    gallery: string[];
  };
  author: {
    name: string;
    location?: string;
  };
  metadata: {
    createdAt: string;
  };
  tags?: string[];
}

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
          <div className="cover-photo-placeholder">
            <FaImage />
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

const InfoSection = ({ currentLoobricate }: { currentLoobricate: LoobricateData }) => (
  <div className="info-section">
    <div className="info-grid">
      <div className="info-item">
        <span className="info-label">Members</span>
        <span className="info-value">{currentLoobricate.members.length}</span>
      </div>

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
    </div>
  </div>
);

const ListingsSection = ({ currentLoobricate }: { currentLoobricate: LoobricateData }) => {
  const [listings, setListings] = useState<Listing[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOffering, setSelectedOffering] = useState<Offering | null>(null);
  const [displayCount, setDisplayCount] = useState(5); // Number of items to show initially
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    const fetchListings = async () => {
      try {
        const response = await fetch(`/api/listings?loobricateId=${currentLoobricate.id}`);
        if (!response.ok) throw new Error('Failed to fetch listings');
        const data = await response.json();
        setListings(data.listings);
        setHasMore(data.listings.length > displayCount);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load listings');
      } finally {
        setIsLoading(false);
      }
    };

    fetchListings();
  }, [currentLoobricate.id, displayCount]);

  const handleLoadMore = () => {
    setDisplayCount(prev => {
      const newCount = prev + 5;
      setHasMore(listings.length > newCount);
      return newCount;
    });
  };

  const handleViewDetails = (listing: any) => {
    const offering: Offering = {
      _id: listing.id,
      title: listing.title,
      description: listing.description,
      offeringType: listing.type.toLowerCase() as 'venue' | 'gear' | 'talent',
      createdAt: listing.metadata.createdAt,
      location: listing.location ? {
        address: listing.location.address || '',
        coordinates: [listing.location.lon, listing.location.lat]
      } : undefined,
      images: listing.photos.gallery || [],
      contact: {
        whatsapp: undefined,
        telegram: undefined
      }
    };
    setSelectedOffering(offering);
  };

  if (isLoading) {
    return <div className="listings-loading">Loading listings...</div>;
  }

  if (error) {
    return <div className="listings-error">Error: {error}</div>;
  }

  return (
    <>
      <div className="listings-section">
        <h3 className="listings-title">Current Listings</h3>
        {listings.length > 0 ? (
          <>
            <div className="listings-grid">
              {listings.slice(0, displayCount).map((listing) => (
                <div key={listing.id} className="listing-card">
                  <div className="listing-image">
                    {listing.photos.gallery[0] ? (
                      <img 
                        src={listing.photos.gallery[0]} 
                        alt={listing.title}
                        loading="lazy"
                      />
                    ) : (
                      <div className="listing-image-placeholder">
                        <FaImage />
                      </div>
                    )}
                  </div>
                  <div className="listing-content">
                    <div className="listing-header">
                      <h3 className="listing-title">{listing.title}</h3>
                      <span className="listing-type">{listing.type}</span>
                    </div>
                    <div className="listing-meta">
                      <span>
                        <FaUser />
                        {listing.author.name}
                      </span>
                      {listing.author.location && (
                        <span>
                          <FaMapMarkerAlt />
                          {listing.author.location}
                        </span>
                      )}
                    </div>
                    <p className="listing-description">{listing.description}</p>
                    <div className="listing-footer">
                      <span className="listing-date">
                        {new Date(listing.metadata.createdAt).toLocaleDateString()}
                      </span>
                      <button 
                        className="listing-view-btn"
                        onClick={() => handleViewDetails(listing)}
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {hasMore && (
              <div className="load-more-container">
                <button 
                  className="load-more-btn"
                  onClick={handleLoadMore}
                >
                  Load More
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="listings-empty">
            <h3>No Active Listings</h3>
            <p>This community doesn't have any active listings at the moment.</p>
          </div>
        )}
      </div>

      {selectedOffering && (
        <OfferingProfile 
          offering={selectedOffering} 
          onClose={() => setSelectedOffering(null)} 
        />
      )}
    </>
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
}

const LoobricateProfile: React.FC<LoobricateProfileProps> = ({
  loobricate,
  onClose,
  isAdmin = false,
  onUpdate
}) => {
  const [activeModal, setActiveModal] = useState<'login' | 'admin' | null>(null);
  const [showLoginForm, setShowLoginForm] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const currentLoobricateData: LoobricateData = 'id' in loobricate ? {
    id: loobricate.id,
    name: loobricate.name,
    description: loobricate.description || '',
    addressLine1: loobricate.address?.split(',')[0] || '',
    city: loobricate.address?.split(',')[1]?.trim() || 'Berlin',
    adminUsername: loobricate.adminUsername || '',
    tags: loobricate.tags || [],
    admins: loobricate.admins || [],
    members: loobricate.members || [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    type: loobricate.type || 'community',
    status: 'active',
    profilePhoto: loobricate.profilePhoto,
    profilePhotoPath: loobricate.profilePhotoPath,
    coverPhoto: loobricate.coverPhoto,
    coverPhotoPath: loobricate.coverPhotoPath
  } : loobricate;

  const [currentLoobricate, setCurrentLoobricate] = useState<LoobricateData>(currentLoobricateData);
  const [isUpdating, setIsUpdating] = useState(false);
  const [showVibeComparison, setShowVibeComparison] = useState(false);
  const { userId } = useGlobalState();
  const [isUploading, setIsUploading] = React.useState(false);
  const [error, setError] = React.useState('');
  const profileInputRef = React.useRef<HTMLInputElement>(null);
  const coverInputRef = React.useRef<HTMLInputElement>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [isLoadingListings, setIsLoadingListings] = useState(false);
  const [listingsError, setListingsError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);

    try {
      const response = await fetch('/api/auth/loobricate-login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username,
          password
        }),
      });

      const data = await response.json();

      if (response.ok) {
        // Convert the loobricate data to the correct format
        const loobricateData: LoobricateData = {
          id: data.loobricate._id,
          name: data.loobricate.name,
          description: data.loobricate.description || '',
          addressLine1: data.loobricate.addressLine1 || '',
          city: data.loobricate.city || '',
          adminUsername: data.loobricate.adminUsername || '',
          tags: data.loobricate.tags || [],
          admins: data.loobricate.admins || [],
          members: data.loobricate.members || [],
          createdAt: data.loobricate.createdAt,
          updatedAt: new Date().toISOString(),
          type: data.loobricate.type || 'community',
          status: 'active',
          profilePhoto: data.loobricate.profilePhoto,
          profilePhotoPath: data.loobricate.profilePhotoPath,
          coverPhoto: data.loobricate.coverPhoto,
          coverPhotoPath: data.loobricate.coverPhotoPath
        };

        setCurrentLoobricate(loobricateData);
        setActiveModal('admin');
        setUsername('');
        setPassword('');
      } else {
        setLoginError(data.details || data.error || 'Invalid credentials');
      }
    } catch (error) {
      console.error('Login error:', error);
      setLoginError('Failed to login. Please try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleUpdate = async (updatedLoobricate: LoobricateData) => {
    setIsUpdating(true);
    try {
      const response = await fetch(`/api/loobricates/${updatedLoobricate.id}`, {
        method: 'GET'
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to verify loobricate update');
      }
      
      const data = await response.json();
      
      // Transform the API response into LoobricateData format
      const verifiedData: LoobricateData = {
        id: data._id,
        name: data.name,
        description: data.description || '',
        addressLine1: data.addressLine1 || '',
        city: data.city || '',
        adminUsername: data.adminUsername || '',
        tags: data.tags || [],
        admins: data.admins || [],
        members: data.members || [],
        createdAt: data.createdAt,
        updatedAt: data.updatedAt || new Date().toISOString(),
        type: data.type || 'community',
        status: data.status || 'active',
        profilePhoto: data.profilePhoto,
        profilePhotoPath: data.profilePhotoPath,
        coverPhoto: data.coverPhoto,
        coverPhotoPath: data.coverPhotoPath
      };

      setCurrentLoobricate(verifiedData);
      if (onUpdate) {
        onUpdate(verifiedData);
      }
      setActiveModal(null);
    } catch (error) {
      console.error('Error verifying loobricate update:', error);
      setLoginError(error instanceof Error ? error.message : 'Failed to verify changes. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAdminPanelClose = () => {
    if (isUpdating) return;
    setShowAdminPanel(false);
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

  const fetchListings = useCallback(async () => {
    setIsLoadingListings(true);
    setListingsError(null);
    try {
      const response = await fetch(
        `/api/listings?loobricateId=${currentLoobricate.id}`
      );
      
      if (!response.ok) {
        throw new Error('Failed to fetch listings');
      }
      
      const data = await response.json();
      setListings(data.listings || []);
    } catch (error) {
      console.error('Error fetching listings:', error);
      setListingsError('Failed to load listings');
    } finally {
      setIsLoadingListings(false);
    }
  }, [currentLoobricate.id]);

  useEffect(() => {
    fetchListings();
  }, [fetchListings]);

  return (
    <div className="loobricate-profile-container">
      <button 
        className="close-button" 
        onClick={onClose} 
        aria-label="Close profile"
      >
        <FaTimes />
      </button>

      <div className="profile-header">
        <div className="cover-photo-section">
          {currentLoobricate.coverPhoto ? (
            <img
              src={currentLoobricate.coverPhoto}
              alt={`${currentLoobricate.name} cover`}
              className="cover-photo"
            />
          ) : (
            <div className="cover-photo-placeholder">
              <FaImage />
            </div>
          )}
          {isAdmin && (
            <div className="cover-photo-overlay" onClick={handleCoverPhotoClick}>
              <button className="edit-photo-button">
                <FaCamera />
                Edit Cover Photo
              </button>
            </div>
          )}
        </div>

        <div className="profile-photo-wrapper">
          <div className="profile-photo">
            {currentLoobricate.profilePhoto ? (
              <img
                src={currentLoobricate.profilePhoto}
                alt={`${currentLoobricate.name} profile`}
                className="profile-photo-img"
              />
            ) : (
              <div className="profile-photo-placeholder">
                <FaUserCircle />
              </div>
            )}
            {isAdmin && (
              <div className="profile-photo-overlay" onClick={handleProfilePhotoClick}>
                <button className="edit-photo-button">
                  <FaCamera />
                  Edit Photo
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="main-content">
        <div className="loobricate-header">
          <h2>{currentLoobricate.name}</h2>
          <p className="description">{currentLoobricate.description}</p>
        </div>

        {error && <div className="error-message">{error}</div>}

        <div className="responsive-sections">
          <InfoSection currentLoobricate={currentLoobricate} />
          <VibeSection 
            currentLoobricate={currentLoobricate}
            showVibeComparison={showVibeComparison}
            onToggleComparison={() => setShowVibeComparison(!showVibeComparison)}
          />
          <ListingsSection currentLoobricate={currentLoobricate} />
        </div>

        {!isAdmin && (
          <div className="admin-login-section">
            <button
              className="admin-login-button"
              onClick={() => setActiveModal('login')}
              disabled={isUpdating}
            >
              <FaLock style={{ marginRight: '0.5rem' }} />
              {isUpdating ? 'Updating...' : 'Admin Login'}
            </button>
          </div>
        )}
      </div>

      {activeModal === 'login' && (
        <div className="modal-overlay visible">
          <div className="login-form">
            <div className="form-header">
              <h2>Admin Login</h2>
              <button 
                className="close-button" 
                onClick={() => {
                  setActiveModal(null);
                  setLoginError('');
                  setUsername('');
                  setPassword('');
                }}
              >
                <FaTimes />
              </button>
            </div>
            <div className="login-form-subtitle">
              {currentLoobricate.name}
            </div>
            <form onSubmit={handleLogin} className="login-form-content">
              <div className="input-group">
                <FaUserCircle className="input-icon" />
                <input
                  type="text"
                  placeholder="Admin Username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="form-input with-icon"
                  required
                />
              </div>
              <div className="input-group">
                <FaLock className="input-icon" />
                <input
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="form-input with-icon"
                  required
                />
              </div>
              {loginError && (
                <div className="error-container">
                  <p className="error-message">{loginError}</p>
                </div>
              )}
              <button 
                type="submit" 
                className="submit-button"
                disabled={isLoggingIn}
              >
                {isLoggingIn ? 'Logging in...' : 'Login'}
              </button>
            </form>
          </div>
        </div>
      )}

      {activeModal === 'admin' && (
        <LoobricateAdminPanel
          loobricateId={currentLoobricate.id}
          onClose={() => setActiveModal(null)}
          onUpdate={handleUpdate}
        />
      )}
    </div>
  );
};

export default LoobricateProfile; 