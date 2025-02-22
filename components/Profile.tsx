'use client';

import React, { useEffect, useState, useCallback } from 'react';
import './Profile.css';
import LoobricateProfile from './LoobricateProfile';
import LoobricateAdminPanel from './LoobricateAdminPanel';
import { useGlobalState } from './GlobalStateContext';
import type { Loobricate } from './GlobalStateContext';
import type { LoobricateData } from '../types/loobricate';
import DailyDump from './DailyDump';
import DailyQuest from './DailyQuest';
import VibeEntity from './VibeEntity';
import { FaImage, FaMapMarkerAlt } from 'react-icons/fa';
import { uploadImage } from '../lib/supabase/client';

// Conversion helper
const convertToLoobricate = (data: LoobricateData): Loobricate => ({
  id: data.id,
  name: data.name,
  description: data.description,
  address: `${data.addressLine1}, ${data.city}`,
  adminUsername: data.adminUsername,
  tags: data.tags,
  type: data.type,
  members: data.members,
  admins: data.admins,
  email: undefined,
  location: undefined
});

const convertToLoobricateData = (loobricate: Loobricate): LoobricateData => {
  const [addressLine1, city] = loobricate.address?.split(', ') || ['', ''];
  return {
    id: loobricate.id,
    name: loobricate.name,
    description: loobricate.description || '',
    addressLine1,
    city,
    adminUsername: loobricate.adminUsername || '',
    tags: loobricate.tags || [],
    type: loobricate.type || 'community',
    members: loobricate.members || [],
    admins: loobricate.admins || [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'active',
    profilePhoto: loobricate.profilePhoto,
    profilePhotoPath: loobricate.profilePhotoPath,
    coverPhoto: loobricate.coverPhoto,
    coverPhotoPath: loobricate.coverPhotoPath
  };
};

// Add type for the connected loobricate from API
interface ConnectedLoobricate {
  id: string;
  name: string;
  type: string;
  role: string;
}

// Add interface for Entry type
interface Entry {
  id: string;
  title: string;
  description: string;
  offeringType: string;
  photos: string[];
  createdAt: string;
  status: string;
  loobricateId: string;
  createdBy: string;
  creatorPseudonym: string;
  location?: string | { lat: number; lon: number };
}

const Profile: React.FC<{
  toggleView?: (view: "Chat" | "Profile" | "Map" | "NFCReader" | "AddEntry") => void;
}> = ({ toggleView }) => {
  const { 
    userId, 
    pseudonym,
    email,
    phone, 
    isAnonymous, 
    clearUserState,
    connectedLoobricates: rawConnectedLoobricates,
    setConnectedLoobricates: setRawConnectedLoobricates,
    setUserState,
    activeCompanion,
    hasChosenCompanion,
    discoveredCompanions
  } = useGlobalState();

  const [entries, setEntries] = useState<Entry[]>([]);
  const [recentDiscoveries, setRecentDiscoveries] = useState<any[]>([]);
  const [routeMessage, setRouteMessage] = useState('');
  const [showDailyDumpModal, setShowDailyDumpModal] = useState(false);
  const [showDailyQuestModal, setShowDailyQuestModal] = useState(false);
  const [loadingState, setLoadingState] = useState<'idle' | 'loading' | 'error' | 'success'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasLoadedInitialData, setHasLoadedInitialData] = useState(false);
  const [hasDumpedToday, setHasDumpedToday] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [filterType, setFilterType] = useState<string>('all');

  // Remove duplicate state
  const [selectedLoobricate, setSelectedLoobricate] = useState<Loobricate | null>(null);
  const [showLoobricateModal, setShowLoobricateModal] = useState(false);
  const [isLoobricateLoading, setIsLoobricateLoading] = useState(false);

  // Add new state at the top of the component
  const [showDiscoveryHint, setShowDiscoveryHint] = useState(false);

  // Add state for edit modal
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  // Add function to refresh entries
  const refreshEntries = useCallback(async () => {
    if (isAnonymous || !userId || userId.startsWith('anon-') || !pseudonym) return;
    
    try {
      const response = await fetch(`/api/user-listings?pseudonym=${encodeURIComponent(pseudonym)}`);
      if (!response.ok) throw new Error('Failed to fetch user entries');
      
      const data = await response.json();
      if (data.entries) {
        setEntries(data.entries);
      }
    } catch (error) {
      console.error('Error refreshing entries:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to refresh entries');
    }
  }, [userId, isAnonymous, pseudonym]);

  // Add effect to refresh entries periodically
  useEffect(() => {
    if (isAnonymous || !userId || userId.startsWith('anon-') || !pseudonym) return;

    // Initial refresh
    refreshEntries();

    // Set up periodic refresh every 30 seconds
    const refreshInterval = setInterval(refreshEntries, 30000);

    return () => clearInterval(refreshInterval);
  }, [refreshEntries, userId, isAnonymous, pseudonym]);

  // Transform raw loobricates into normalized form, handling potential invalid data
  const connectedLoobricates = React.useMemo(() => 
    (rawConnectedLoobricates || [])
      .map(loobricate => {
        // Handle string IDs (temporary data) silently
        if (typeof loobricate === 'string') return null;
        
        // Ensure loobricate object has required fields
        if (!loobricate?.id || !loobricate?.name) {
          console.debug('Skipping invalid loobricate:', loobricate);
          return null;
        }
        
        return {
          id: loobricate.id,
          name: loobricate.name,
          description: loobricate.description || '',
          address: loobricate.address || '',
          adminUsername: loobricate.adminUsername || '',
          tags: loobricate.tags || [],
          type: loobricate.type || 'community',
          members: loobricate.members || [],
          admins: loobricate.admins || [],
          email: undefined,
          location: undefined
        } as Loobricate;
      })
      .filter((l): l is NonNullable<typeof l> => l !== null)
  , [rawConnectedLoobricates]);

  useEffect(() => {
    const fetchUserData = async () => {
      // Skip if we've already loaded the data
      if (hasLoadedInitialData) return;

      // Handle anonymous users
      if (isAnonymous || !userId || userId.startsWith('anon-')) {
        setRouteMessage('You are browsing anonymously. Sign in to access more features.');
        setLoadingState('success');
        setHasLoadedInitialData(true);
        return;
      }

      try {
        setLoadingState('loading');
        console.log('Fetching data for user:', userId);
        const response = await fetch(`/api/profile?uid=${encodeURIComponent(userId)}`);
        
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data) {
          console.log('Profile - Received user data:', data);
          
          // Only update if we have valid data
          if (data.user) {
            const shouldUpdateGlobal = 
              data.user.pseudonym !== pseudonym ||
              data.user.email !== email ||
              data.user.phone !== phone ||
              JSON.stringify(data.connectedLoobricates) !== JSON.stringify(rawConnectedLoobricates);

            if (shouldUpdateGlobal) {
              setUserState({
                userId: userId,
                pseudonym: data.user.pseudonym,
                email: data.user.email,
                phone: data.user.phone,
                isAnonymous: false,
                connectedLoobricates: data.connectedLoobricates || [],
                activeCompanion: data.user.activeCompanion || activeCompanion,
                hasChosenCompanion: data.user.hasChosenCompanion ?? hasChosenCompanion,
                discoveredCompanions: data.user.discoveredCompanions || discoveredCompanions || []
              });
            }
          }
          
          // Set local state
          if (data.entries) {
            // Sort entries by creation date, newest first
            const sortedEntries = data.entries.sort((a: Entry, b: Entry) => 
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
            setEntries(sortedEntries);
          }
          setRecentDiscoveries(data.discoveries || []);
          setLoadingState('success');
          setHasLoadedInitialData(true);
          setRouteMessage('');
        } else {
          console.error('Failed to fetch user data:', data.error);
          setErrorMessage(data.error || 'Failed to fetch user data');
          setLoadingState('error');
        }
      } catch (error) {
        console.error('Error fetching user data:', error);
        setErrorMessage(error instanceof Error ? error.message : 'An unexpected error occurred');
        setLoadingState('error');
      }
    };

    fetchUserData();
  }, [userId, isAnonymous, hasLoadedInitialData, pseudonym, email, phone, rawConnectedLoobricates, setUserState]);

  // Add effect to check if user has dumped today
  useEffect(() => {
    const checkDumpStatus = async () => {
      if (!userId || userId.startsWith('anon-')) return;
      
      try {
        const response = await fetch(`/api/daily-dumps/today?userId=${userId}`);
        const data = await response.json();
        setHasDumpedToday(data.hasDumped);
      } catch (error) {
        console.error('Error checking dump status:', error);
      }
    };

    checkDumpStatus();
  }, [userId]);

  // Log Out Button Handler
  const handleLogOut = () => {
    clearUserState();
    window.location.reload();
  };

  // Placeholder for button clicks
  const handlePlaceholderClick = () => {
    alert('Feature coming soon!');
  };

  // Update the handleLoobricateClick function
  const handleLoobricateClick = async (loobricate: Loobricate) => {
    setIsLoobricateLoading(true);
    setShowLoobricateModal(true);
    
    try {
      // Fetch fresh data from the server
      const response = await fetch(`/api/loobricates/${loobricate.id}`);
      if (!response.ok) {
        throw new Error('Failed to fetch Loobricate data');
      }
      const freshData = await response.json();
      
      // Update the selected Loobricate with fresh data
      setSelectedLoobricate({
        ...loobricate,
        members: freshData.members || [],
        admins: freshData.admins || [],
        description: freshData.description || loobricate.description || '',
        tags: freshData.tags || loobricate.tags || [],
        profilePhoto: freshData.profilePhoto,
        profilePhotoPath: freshData.profilePhotoPath,
        coverPhoto: freshData.coverPhoto,
        coverPhotoPath: freshData.coverPhotoPath
      });
    } catch (error) {
      console.error('Error fetching Loobricate details:', error);
      // Fallback to existing data if fetch fails
      setSelectedLoobricate(loobricate);
    } finally {
      setIsLoobricateLoading(false);
    }
  };

  // Handle modal close
  const handleModalClose = () => {
    setSelectedLoobricate(null);
    setShowLoobricateModal(false);
  };

  // Handle Loobricate update
  const handleLoobricateUpdate = (updatedData: LoobricateData) => {
    if (!selectedLoobricate) return;

    // Update the loobricate in the global state
    const updatedLoobricates = rawConnectedLoobricates.map(l => {
      if (typeof l === 'string') return l;
      return l.id === updatedData.id ? {
        ...l,
        name: updatedData.name,
        description: updatedData.description,
        address: `${updatedData.addressLine1}, ${updatedData.city}`,
        adminUsername: updatedData.adminUsername,
        tags: updatedData.tags,
        members: updatedData.members,
        admins: updatedData.admins,
        type: updatedData.type,
        profilePhoto: updatedData.profilePhoto,
        profilePhotoPath: updatedData.profilePhotoPath,
        coverPhoto: updatedData.coverPhoto,
        coverPhotoPath: updatedData.coverPhotoPath
      } : l;
    });

    setRawConnectedLoobricates(updatedLoobricates);
    setSelectedLoobricate(prevState => 
      prevState ? {
        ...prevState,
        name: updatedData.name,
        description: updatedData.description,
        address: `${updatedData.addressLine1}, ${updatedData.city}`,
        adminUsername: updatedData.adminUsername,
        tags: updatedData.tags,
        members: updatedData.members,
        admins: updatedData.admins,
        type: updatedData.type,
        profilePhoto: updatedData.profilePhoto,
        profilePhotoPath: updatedData.profilePhotoPath,
        coverPhoto: updatedData.coverPhoto,
        coverPhotoPath: updatedData.coverPhotoPath
      } : null
    );
  };

  // Add placeholder badges for anonymous users
  const placeholderBadges = [
    { id: '1', name: '?' },
    { id: '2', name: '?' },
    { id: '3', name: '?' }
  ];

  const handleLoginClick = () => {
    window.location.reload();
  };

  // Add function to get filtered and sorted entries
  const getFilteredAndSortedEntries = useCallback(() => {
    let filtered = [...entries];
    
    // Apply type filter
    if (filterType !== 'all') {
      filtered = filtered.filter(entry => entry.offeringType.toLowerCase() === filterType);
    }
    
    // Apply sort
    filtered.sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });
    
    return filtered;
  }, [entries, filterType, sortOrder]);

  // Add function to handle edit submission
  const handleEditSubmit = async (updatedEntry: Entry) => {
    try {
      setIsUpdating(true);
      const response = await fetch(`/api/entries/${updatedEntry.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updatedEntry),
      });

      if (!response.ok) {
        throw new Error('Failed to update entry');
      }

      // Update local state
      setEntries(prev => 
        prev.map(entry => 
          entry.id === updatedEntry.id ? updatedEntry : entry
        )
      );

      setIsEditModalOpen(false);
      setEditingEntry(null);
    } catch (error) {
      console.error('Error updating entry:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to update entry');
    } finally {
      setIsUpdating(false);
    }
  };

  // Add this component for the edit modal
  const EditEntryModal = ({ entry, onClose, onSubmit }: { 
    entry: Entry; 
    onClose: () => void;
    onSubmit: (updatedEntry: Entry) => void;
  }) => {
    const [formData, setFormData] = useState(entry);
    const [isUploading, setIsUploading] = useState(false);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { name, value } = e.target;
      setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files) return;

      try {
        setIsUploading(true);
        const newPhotos = Array.from(files).filter(file => file.type.startsWith('image/'));
        
        if (newPhotos.length + formData.photos.length > 5) {
          throw new Error('Maximum 5 photos allowed');
        }

        const uploadedPhotos = await Promise.all(
          newPhotos.map(async (file) => {
            const { url, path } = await uploadImage(
              file,
              'entry-photos',
              formData.offeringType.toLowerCase(),
              userId
            );
            return url;
          })
        );

        setFormData(prev => ({
          ...prev,
          photos: [...prev.photos, ...uploadedPhotos]
        }));
      } catch (error) {
        console.error('Error uploading photos:', error);
      } finally {
        setIsUploading(false);
      }
    };

    const removePhoto = (index: number) => {
      setFormData(prev => ({
        ...prev,
        photos: prev.photos.filter((_, i) => i !== index)
      }));
    };

    return (
      <div className="modal-overlay">
        <div className="edit-modal">
          <div className="modal-header">
            <h2>Edit Entry</h2>
            <button onClick={onClose} className="close-button">×</button>
          </div>
          <div className="modal-content">
            <div className="form-group">
              <label>Title</label>
              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleInputChange}
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                className="form-input"
                rows={4}
              />
            </div>
            <div className="form-group">
              <label>Photos</label>
              <div className="photos-grid">
                {formData.photos.map((photo, index) => (
                  <div key={index} className="photo-item">
                    <img src={photo} alt={`Entry photo ${index + 1}`} />
                    <button 
                      onClick={() => removePhoto(index)}
                      className="remove-photo"
                    >
                      ×
                    </button>
                  </div>
                ))}
                {formData.photos.length < 5 && (
                  <div className="add-photo">
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handlePhotoUpload}
                      disabled={isUploading}
                    />
                    {isUploading ? 'Uploading...' : 'Add Photo'}
                  </div>
                )}
              </div>
            </div>
            <div className="modal-actions">
              <button 
                onClick={() => onSubmit(formData)}
                className="submit-button"
                disabled={isUpdating}
              >
                {isUpdating ? 'Updating...' : 'Save Changes'}
              </button>
              <button 
                onClick={onClose}
                className="cancel-button"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="profile-container">
      <div className="profile-box">
        <div className="profile-header">
          <div className="pseudonym-section">
            <div className="pseudonym-container">
              <p className="pseudonym-label">Pseudonym:</p>
              <p className="pseudonym-value">
                {isAnonymous ? 'Anonymous User' : pseudonym}
              </p>
            </div>
            
            {/* Connected Loobricates Section */}
            <div className="connected-loobricates">
              {isAnonymous ? (
                <div className="anonymous-loobricates">
                  <div className="badges-container">
                    {placeholderBadges.map((badge) => (
                      <div
                        key={badge.id}
                        className="badge-placeholder"
                      >
                        <div className="badge-avatar">?</div>
                        <span className="badge-name">Loobricate</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : connectedLoobricates.length > 0 ? (
                <div className="badges-container">
                  {connectedLoobricates.map((loobricate) => (
                    <button
                      key={loobricate.id}
                      onClick={() => handleLoobricateClick(loobricate)}
                      className="loobricate-badge"
                    >
                      <div className="badge-avatar">
                        {loobricate.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="badge-name">{loobricate.name}</span>
                      {loobricate.role === 'admin' && (
                        <span className="admin-indicator">Admin</span>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="empty-loobricates">
                  <p className="empty-message">Discover Loobricates in the wild to join them</p>
                  <button 
                    onClick={() => setShowDiscoveryHint(!showDiscoveryHint)}
                    className="add-loobricate-button"
                  >
                    How to Find Loobricates
                  </button>
                  
                  {showDiscoveryHint && (
                    <div className="discovery-hint">
                      <p>Currently, Loobricates can only be discovered in real life! Explore your neighborhood and look for the Loob logo at local businesses, community boards, and events near you.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          {routeMessage && <p className="route-message">{routeMessage}</p>}
        </div>

        <div className="visualization-container">
          <VibeEntity 
            entityId={userId || 'default'} 
            className="profile-vibe-entity"
            onStateUpdate={async (state) => {
              try {
                await fetch('/api/vibe_entities', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ id: userId, state })
                });
              } catch (error) {
                console.error('Failed to update vibe state:', error);
              }
            }}
          />
        </div>

        {/* For anonymous users, show welcome message */}
        {isAnonymous ? (
          <div className="anonymous-message">
            <h2>Welcome to Loob!</h2>
            <p>Join our community to unlock all features:</p>
            <ul>
              <li>Connect with Loobricates in your area</li>
              <li>Track your daily journey with Dumps and Quests</li>
              <li>Discover and share new experiences</li>
              <li>Build your personal Loobrary</li>
            </ul>
            <button 
              onClick={handleLoginClick}
              className="loobricate-login-button"
            >
              Log In to Get Started
            </button>
          </div>
        ) : (
          <>
            {/* Daily Challenges Section */}
            <div className="daily-section">
              <div className="daily-buttons-container">
                <div>
                  <button
                    className="daily-dump-button"
                    onClick={() => setShowDailyDumpModal(true)}
                    disabled={hasDumpedToday}
                  >
                    Daily Dump
                    {hasDumpedToday && (
                      <span className="completion-indicator">✓ Done Today</span>
                    )}
                  </button>
                  <p className="helper-text">
                    Share thoughts and goals to help Loob understand you better.
                  </p>
                </div>
                <div>
                  <button
                    className={`daily-quest-button ${!hasDumpedToday ? 'locked' : ''}`}
                    onClick={() => setShowDailyQuestModal(true)}
                    disabled={!hasDumpedToday}
                  >
                    Daily Quest
                    {!hasDumpedToday && (
                      <span className="lock-indicator">Locked</span>
                    )}
                  </button>
                  <p className="helper-text">
                    {hasDumpedToday 
                      ? "Receive a mystical quest based on your journey so far."
                      : "Complete a Daily Dump first to unlock your quest."}
                  </p>
                </div>
              </div>
            </div>

            {/* Recent Discoveries Section */}
            <div className="profile-section">
              <h2 className="section-heading">Recent Discoveries</h2>
              {recentDiscoveries.length > 0 ? (
                <ul className="list">
                  {recentDiscoveries.map((r) => (
                    <li key={r.id} className="list-item">
                      <div className="list-item-content">
                        <span>{r.title}</span>
                        <p>Visited on: {new Date(r.dateVisited).toLocaleDateString()}</p>
                      </div>
                      <div className="button-group">
                        <button 
                          className="inline-button"
                          onClick={() => toggleView && toggleView("Map")}
                        >
                          View on Map
                        </button>
                        <button className="inline-button" onClick={handlePlaceholderClick}>
                          Share
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="empty-message">You have no recent discoveries yet.</p>
              )}
            </div>

            {/* Recent Entries Section */}
            <div className="profile-section">
              <div className="section-header">
                <h2 className="section-heading">Recent Entries</h2>
                <div className="entry-controls">
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                    className="filter-select"
                  >
                    <option value="all">All Types</option>
                    <option value="venue">Venues</option>
                    <option value="talent">Talent</option>
                    <option value="gear">Gear</option>
                  </select>
                  <button
                    onClick={() => setSortOrder(prev => prev === 'newest' ? 'oldest' : 'newest')}
                    className="sort-button"
                  >
                    {sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}
                  </button>
                </div>
              </div>

              <div className="entries-grid">
                {getFilteredAndSortedEntries().map((entry) => (
                  <div key={entry.id} className="entry-card">
                    <div className="entry-image">
                      {entry.photos && entry.photos.length > 0 ? (
                        <img 
                          src={entry.photos[0]} 
                          alt={entry.title}
                          loading="lazy"
                        />
                      ) : (
                        <div className="entry-image-placeholder">
                          <FaImage />
                        </div>
                      )}
                    </div>
                    <div className="entry-content">
                      <div className="entry-header">
                        <h3 className="entry-title">{entry.title}</h3>
                        <span className="entry-type">{entry.offeringType}</span>
                      </div>
                      <p className="entry-description">{entry.description}</p>
                      {entry.location && typeof entry.location === 'string' ? (
                        <div className="entry-location">
                          <FaMapMarkerAlt />
                          <span>{entry.location}</span>
                        </div>
                      ) : entry.location && typeof entry.location === 'object' ? (
                        <div className="entry-location">
                          <FaMapMarkerAlt />
                          <span>
                            {`${entry.location.lat.toFixed(4)}, ${entry.location.lon.toFixed(4)}`}
                          </span>
                        </div>
                      ) : null}
                      <div className="entry-footer">
                        <span className="entry-date">
                          {new Date(entry.createdAt).toLocaleDateString()}
                        </span>
                        <div className="entry-actions">
                          <button 
                            onClick={() => {
                              setEditingEntry(entry);
                              setIsEditModalOpen(true);
                            }}
                            className="edit-button"
                          >
                            Edit
                          </button>
                          <button 
                            onClick={() => toggleView && toggleView("Map")}
                            className="view-map-button"
                          >
                            View on Map
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Buttons Container */}
        <div className="buttons-container">
          <div className="button-group">
            {!isAnonymous && (
              <button className="logout-button" onClick={handleLogOut}>
                Log Out
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
      {showDailyDumpModal && !isAnonymous && (
        <div className={`modal-overlay ${showDailyDumpModal ? 'visible' : ''}`}>
          <DailyDump 
            isOpen={showDailyDumpModal}
            onClose={() => setShowDailyDumpModal(false)}
            onDumpComplete={() => {
              setHasDumpedToday(true);
              setShowDailyDumpModal(false);
            }}
          />
        </div>
      )}

      {showDailyQuestModal && !isAnonymous && (
        <div className={`modal-overlay ${showDailyQuestModal ? 'visible' : ''}`}>
          <DailyQuest 
            hasDumpedToday={hasDumpedToday}
            onOpenDump={() => {
              setShowDailyQuestModal(false);
              setShowDailyDumpModal(true);
            }}
            onClose={() => setShowDailyQuestModal(false)}
          />
        </div>
      )}

      {showLoobricateModal && (
        <div className={`modal-overlay ${showLoobricateModal ? 'visible' : ''}`}>
          {isLoobricateLoading ? (
            <div className="loading-container">
              <div className="loading-spinner"></div>
              <p className="loading-text">Loading Loobricate...</p>
            </div>
          ) : selectedLoobricate && (
            selectedLoobricate.admins?.includes(userId || '') ? (
              <LoobricateAdminPanel
                loobricateId={selectedLoobricate.id}
                onClose={handleModalClose}
                onUpdate={handleLoobricateUpdate}
              />
            ) : (
              <LoobricateProfile
                loobricate={convertToLoobricateData(selectedLoobricate)}
                onClose={handleModalClose}
                onUpdate={handleLoobricateUpdate}
              />
            )
          )}
        </div>
      )}

      {/* Edit Modal */}
      {isEditModalOpen && editingEntry && (
        <EditEntryModal
          entry={editingEntry}
          onClose={() => {
            setIsEditModalOpen(false);
            setEditingEntry(null);
          }}
          onSubmit={handleEditSubmit}
        />
      )}
    </div>
  );
};

export default Profile;
