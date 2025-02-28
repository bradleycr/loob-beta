'use client';

import React, { useEffect, useState, useCallback, FC } from 'react';
import './Profile.css';
import { LoobricateProfile } from './LoobricateProfile';
import { LoobricateAdminPanel } from './LoobricateAdminPanel';
import { useGlobalState } from './GlobalStateContext';
import type { Loobricate } from './GlobalStateContext';
import type { LoobricateData } from '../types/loobricate';
import { DailyDump } from './DailyDump';
import { DailyQuest } from './DailyQuest';
import { VibeEntity } from './VibeEntity';
import { FaImage, FaMapMarkerAlt } from 'react-icons/fa';
import { uploadImage } from '../lib/supabase/client';
import { EditEntryModal } from './EditEntryModal';
import { ViewType } from '../app/page';

// Conversion helper
const convertToLoobricate = (data: LoobricateData): Loobricate => ({
  id: data.id,
  name: data.name,
  description: data.description,
  address: `${data.addressLine1}, ${data.city}`,
  adminUsername: data.adminUsername,
  tags: data.tags,
  type: (data.type || 'community') as 'community' | 'venue' | 'gear' | 'talent',
  members: data.members,
  admins: data.admins,
  email: undefined,
  location: undefined,
  dataType: 'loobricate' as const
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
  status: 'available' | 'unavailable' | 'maintenance';
  loobricateId: string;
  createdBy: string;
  creatorPseudonym: string;
  location?: string | { lat: number; lon: number };
}

interface ProfileProps {
  toggleView?: (view: ViewType) => void;
  setActiveLoobricate?: (loobricate: Loobricate) => void;
}

export const Profile: FC<ProfileProps> = ({ toggleView, setActiveLoobricate }) => {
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
    discoveredCompanions,
    setView,
    setActiveLoobricate: globalSetActiveLoobricate
  } = useGlobalState();

  // Initialize state with empty arrays and proper types
  const [entries, setEntries] = useState<Entry[]>([]);
  const [recentDiscoveries, setRecentDiscoveries] = useState<any[]>([]);
  const [routeMessage, setRouteMessage] = useState<string>('');
  const [showDailyDumpModal, setShowDailyDumpModal] = useState<boolean>(false);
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
  const [isEntriesLoading, setIsEntriesLoading] = useState(false);

  // Add function to refresh entries
  const refreshEntries = useCallback(async () => {
    if (isAnonymous || !userId || userId.startsWith('anon-') || !pseudonym) return;
    
    try {
      setIsEntriesLoading(true);
      const response = await fetch(`/api/user-listings?pseudonym=${encodeURIComponent(pseudonym)}`);
      if (!response.ok) throw new Error('Failed to fetch user entries');
      
      const data = await response.json();
      if (data.entries) {
        setEntries(data.entries);
      }
    } catch (error) {
      console.error('Error refreshing entries:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to refresh entries');
    } finally {
      setIsEntriesLoading(false);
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
        
        // Convert to Loobricate type
        return {
          id: loobricate.id,
          name: loobricate.name,
          description: loobricate.description || '',
          address: loobricate.address || '',  // Use existing address or empty string
          adminUsername: loobricate.adminUsername || '',
          tags: loobricate.tags || [],
          type: (loobricate.type || 'community') as 'community' | 'venue' | 'gear' | 'talent',
          members: loobricate.members || [],
          admins: loobricate.admins || [],
          email: undefined,
          location: undefined,
          dataType: 'loobricate' as const,
          isLoobricate: true,
          role: loobricate.admins?.includes(userId || '') ? 'admin' : 'member',
          profilePhoto: loobricate.profilePhoto,
          profilePhotoPath: loobricate.profilePhotoPath,
          coverPhoto: loobricate.coverPhoto,
          coverPhotoPath: loobricate.coverPhotoPath
        } as Loobricate;
      })
      .filter((l): l is NonNullable<typeof l> => l !== null)
  , [rawConnectedLoobricates, userId]);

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
  const checkDumpStatus = useCallback(async () => {
    if (!userId) return;
    try {
      const response = await fetch(`/api/daily-dumps/today?userId=${encodeURIComponent(userId)}`);
      if (!response.ok) {
        throw new Error('Failed to check dump status');
      }
      const data = await response.json();
      setHasDumpedToday(data?.hasDumped ?? false);
    } catch (error) {
      console.error('Error checking dump status:', error);
      setHasDumpedToday(false);
    }
  }, [userId]);

  useEffect(() => {
    checkDumpStatus();
  }, [checkDumpStatus]);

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
    try {
      setIsLoobricateLoading(true);
      const response = await fetch(`/api/auth/loobricate-auth`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: loobricate.adminUsername,
          loobricateId: loobricate.id
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to authenticate with loobricate');
      }

      const data = await response.json();
      setSelectedLoobricate(data);
      setShowLoobricateModal(true);
      if (globalSetActiveLoobricate) {
        globalSetActiveLoobricate(data);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to authenticate with loobricate';
      alert(errorMessage);
      console.error('Error authenticating with loobricate:', error);
    } finally {
      setIsLoobricateLoading(false);
    }
  };

  // Add effect to load entries when view becomes active
  useEffect(() => {
    // Force refresh entries when component mounts
    if (!isAnonymous && userId && !userId.startsWith('anon-') && pseudonym) {
      refreshEntries();
    }
  }, []); // Empty dependency array to run only on mount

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
        type: (updatedData.type || 'community') as 'community' | 'venue' | 'gear' | 'talent',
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
        type: (updatedData.type || 'community') as 'community' | 'venue' | 'gear' | 'talent',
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
      console.log('Updating entry:', updatedEntry);
      setIsUpdating(true);
      
      // Prepare the data for the API
      const entryData = {
        title: updatedEntry.title,
        description: updatedEntry.description,
        status: updatedEntry.status,
        photos: updatedEntry.photos,
        // Include other fields that might have changed
        location: updatedEntry.location
      };
      
      // Use PATCH instead of PUT as that's what the API endpoint supports
      const response = await fetch(`/api/entries/${updatedEntry.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(entryData),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update entry');
      }
      
      // Get the updated entry from the response
      const updatedData = await response.json();
      
      // Update local state with the response data to ensure consistency
      setEntries(prevEntries => 
        prevEntries.map(entry => 
          entry.id === updatedEntry.id ? {
            ...entry,
            ...updatedData,
            // Ensure photos is always an array
            photos: Array.isArray(updatedData.photos) 
              ? updatedData.photos 
              : updatedData.photos?.gallery || entry.photos || []
          } : entry
        )
      );
      
      // Close the modal
      setIsEditModalOpen(false);
      setEditingEntry(null);
    } catch (error) {
      console.error('Error updating entry:', error);
      alert(error instanceof Error ? error.message : 'Failed to update entry. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  // Update the useEffect for loading entries
  useEffect(() => {
    const loadEntries = async () => {
      try {
        const response = await fetch('/api/user-listings');
        if (response.ok) {
          const data = await response.json();
          setEntries(data.entries || []);
        }
      } catch (error) {
        console.error('Failed to load entries:', error);
      }
    };
    
    loadEntries();
  }, []);

  return (
    <div className="profile-root">
      <div className="profile-container">
        <div className="profile-content">
          <div className="pseudonym-section">
            <div className="text-center mb-4">
              <h2 className="pseudonym-label">Pseudonym:</h2>
              <h1 className="pseudonym-value">{pseudonym || 'Anonymous'}</h1>
            </div>
          </div>

          {/* Connected Loobricates */}
          <div className="connected-loobricates">
            <div className="badges-container">
              {connectedLoobricates.map((loobricate) => (
                <div
                  key={loobricate.id}
                  className="loobricate-badge"
                  onClick={() => handleLoobricateClick(loobricate)}
                  role="button"
                  tabIndex={0}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      handleLoobricateClick(loobricate);
                    }
                  }}
                  aria-label={`View ${loobricate.name} profile`}
                >
                  <div className="badge-avatar">
                    {loobricate.profilePhoto ? (
                      <img 
                        src={loobricate.profilePhoto} 
                        alt={loobricate.name} 
                        loading="lazy"
                      />
                    ) : (
                      loobricate.name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="badge-name">{loobricate.name}</div>
                  {loobricate.admins && Array.isArray(loobricate.admins) && userId && 
                    loobricate.admins.some(adminId => adminId === userId) && (
                    <div className="admin-indicator">Admin</div>
                  )}
                </div>
              ))}
              {/* Add Loobricate button */}
              <button
                className="btn-primary add-loobricate-button"
                onClick={() => setView('AddEntry')}
                aria-label="Add new loobricate"
              >
                +
              </button>
            </div>
          </div>

          {/* Daily Actions */}
          <div className="daily-actions">
            <div className="companion-share-section">
              <h3 className="gradient-title text-xl mb-2">Share With Your Companions</h3>
              <p className="helper-text mb-4">
                Help your companions understand you better by sharing your thoughts, experiences, and feelings.
              </p>
              <button 
                className="btn-secondary"
                onClick={() => setShowDailyDumpModal(true)}
              >
                Unload Your Mind
              </button>
            </div>

            <div className="quest-section mt-6">
              <button 
                className="btn-tertiary"
                onClick={() => hasDumpedToday && setShowDailyQuestModal(true)}
                disabled={!hasDumpedToday}
              >
                Daily Quest
              </button>
              {!hasDumpedToday && (
                <p className="helper-text">
                  Share your thoughts first to unlock today's quest.
                </p>
              )}
            </div>
          </div>

          {/* Recent Discoveries */}
          <div className="recent-discoveries">
            <h2>Recent Discoveries</h2>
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
              <p>You have no recent discoveries yet.</p>
            )}
          </div>

          {/* Recent Entries */}
          <div className="recent-entries">
            <div className="section-header">
              <h2>Recent Entries</h2>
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
            <div className="entries-grid" data-testid="entries-grid">
              {isEntriesLoading ? (
                <div className="loading-container">
                  <div className="loading-spinner"></div>
                  <p className="loading-text">Loading entries...</p>
                </div>
              ) : (
                getFilteredAndSortedEntries().map((entry) => (
                  <div key={entry.id} className="entry-card">
                    {entry.photos && entry.photos.length > 0 && (
                      <div className="entry-photo">
                        <img src={entry.photos[0]} alt={entry.title} />
                      </div>
                    )}
                    <div className="entry-content">
                      <div className="entry-header">
                        <h3 className="entry-title">{entry.title}</h3>
                        <span className="entry-type">{entry.offeringType}</span>
                        <button
                          className="btn-accent edit-button"
                          onClick={() => {
                            setEditingEntry(entry);
                            setIsEditModalOpen(true);
                          }}
                          aria-label={`Edit ${entry.title}`}
                        >
                          Edit
                        </button>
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
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      {showDailyDumpModal && (
        <div className="modal-overlay visible">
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

      {showDailyQuestModal && (
        <div className="modal-overlay visible">
          <DailyQuest 
            hasDumpedToday={hasDumpedToday}
            onOpenDump={() => setShowDailyDumpModal(true)}
            onClose={() => setShowDailyQuestModal(false)}
          />
        </div>
      )}

      {isEditModalOpen && editingEntry && (
        <div role="dialog" aria-modal="true" aria-labelledby="edit-entry-title">
          <EditEntryModal
            entry={editingEntry}
            onClose={() => {
              setIsEditModalOpen(false);
              setEditingEntry(null);
            }}
            onSubmit={handleEditSubmit}
            isUpdating={isUpdating}
          />
        </div>
      )}

      {showLoobricateModal && selectedLoobricate && (
        <div className="modal-overlay visible">
          <LoobricateProfile
            loobricate={selectedLoobricate}
            onClose={handleModalClose}
            isAdmin={selectedLoobricate.admins?.includes(userId || '')}
            onUpdate={handleLoobricateUpdate}
          />
        </div>
      )}
    </div>
  );
};

