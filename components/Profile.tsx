'use client';

import React, { useEffect, useState, useCallback, FC } from 'react';
import './Profile.css';
import { LoobricateProfile } from './LoobricateProfile';
import { LoobricateAdminPanel } from './LoobricateAdminPanel';
import { useGlobalState } from './GlobalStateContext';
import type { GlobalState, User } from './GlobalStateContext';
import type { Loobricate } from './GlobalStateContext';
import type { LoobricateData } from '../types/loobricate';
import { DailyDump } from './DailyDump';
import { DailyQuest } from './DailyQuest';
import { VibeEntity } from './VibeEntity';
import { FaImage, FaMapMarkerAlt, FaSort, FaFilter, FaPlus, FaEdit } from 'react-icons/fa';
import { uploadImage } from '../lib/supabase/client';
import { EditEntryModal } from './EditEntryModal';
import { ViewType } from '../app/page';
import { ErrorBoundary, useErrorHandler } from './ErrorBoundary';
import { LoadingState } from './LoadingState';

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
  loobricateCount?: number;
}

interface ProfileProps {
  toggleView: (view: ViewType) => void;
  setActiveLoobricate: (loobricate: Loobricate | null) => void;
}

export const Profile: FC<ProfileProps> = ({ toggleView, setActiveLoobricate }) => {
  const { user, setUser, setView } = useGlobalState() as GlobalState;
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

  const { error, isLoading, handleError } = useErrorHandler(async () => {
    const response = await fetch('/api/entries');
    if (!response.ok) {
      throw new Error('Failed to fetch entries');
    }
    const data = await response.json();
    setEntries(data.entries);
  });

  // Add function to refresh entries
  const refreshEntries = useCallback(async () => {
    if (user.isAnonymous || !user.userId || user.userId.startsWith('anon-') || !user.pseudonym) return;
    
    try {
      setIsEntriesLoading(true);
      const response = await fetch(`/api/user-listings?pseudonym=${encodeURIComponent(user.pseudonym)}`);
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
  }, [user.isAnonymous, user.userId, user.pseudonym]);

  // Add effect to refresh entries periodically
  useEffect(() => {
    if (user.isAnonymous || !user.userId || user.userId.startsWith('anon-') || !user.pseudonym) return;

    // Initial refresh
    refreshEntries();

    // Set up periodic refresh every 30 seconds
    const refreshInterval = setInterval(refreshEntries, 30000);

    return () => clearInterval(refreshInterval);
  }, [refreshEntries, user.isAnonymous, user.userId, user.pseudonym]);

  // Transform raw loobricates into normalized form, handling potential invalid data
  const connectedLoobricates = React.useMemo(() => 
    (user.connectedLoobricates || [])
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
          role: loobricate.admins?.includes(user.userId || '') ? 'admin' : 'member',
          profilePhoto: loobricate.profilePhoto,
          profilePhotoPath: loobricate.profilePhotoPath,
          coverPhoto: loobricate.coverPhoto,
          coverPhotoPath: loobricate.coverPhotoPath
        } as Loobricate;
      })
      .filter((l): l is NonNullable<typeof l> => l !== null)
  , [user.connectedLoobricates, user.userId]);

  useEffect(() => {
    const fetchUserData = async () => {
      // Skip if we've already loaded the data
      if (hasLoadedInitialData) return;

      // Handle anonymous users
      if (user.isAnonymous || !user.userId || user.userId.startsWith('anon-')) {
        setRouteMessage('You are browsing anonymously. Sign in to access more features.');
        setLoadingState('success');
        setHasLoadedInitialData(true);
        return;
      }

      try {
        setLoadingState('loading');
        console.log('Fetching data for user:', user.userId);
        const response = await fetch(`/api/profile?uid=${encodeURIComponent(user.userId)}`);
        
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data) {
          console.log('Profile - Received user data:', data);
          
          // Only update if we have valid data
          if (data.user) {
            const shouldUpdateGlobal = 
              data.user.pseudonym !== user.pseudonym ||
              data.user.email !== user.email ||
              data.user.phone !== user.phone ||
              JSON.stringify(data.connectedLoobricates) !== JSON.stringify(user.connectedLoobricates);

            if (shouldUpdateGlobal) {
              setUser({
                userId: user.userId,
                pseudonym: data.user.pseudonym,
                email: data.user.email,
                phone: data.user.phone,
                isAnonymous: false,
                connectedLoobricates: data.connectedLoobricates || [],
                activeCompanion: data.user.activeCompanion || user.activeCompanion,
                activeLoobricate: data.user.activeLoobricate || null,
                hasChosenCompanion: data.user.hasChosenCompanion ?? user.hasChosenCompanion,
                discoveredCompanions: data.user.discoveredCompanions || user.discoveredCompanions || []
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
  }, [user.userId, user.isAnonymous, hasLoadedInitialData, user.pseudonym, user.email, user.phone, user.connectedLoobricates, setUser]);

  // Add effect to check if user has dumped today
  const checkDumpStatus = useCallback(async () => {
    if (!user.userId) return;
    try {
      const response = await fetch(`/api/daily-dumps/today?userId=${encodeURIComponent(user.userId)}`);
      if (!response.ok) {
        throw new Error('Failed to check dump status');
      }
      const data = await response.json();
      setHasDumpedToday(data?.hasDumped ?? false);
    } catch (error) {
      console.error('Error checking dump status:', error);
      setHasDumpedToday(false);
    }
  }, [user.userId]);

  useEffect(() => {
    checkDumpStatus();
  }, [checkDumpStatus]);

  // Log Out Button Handler
  const handleLogOut = () => {
    const emptyUser: User = {
      userId: '',
      pseudonym: '',
      email: '',
      phone: '',
      isAnonymous: true,
      connectedLoobricates: [],
      activeCompanion: null,
      activeLoobricate: null,
      hasChosenCompanion: false,
      discoveredCompanions: []
    };
    setUser(emptyUser);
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
      if (setActiveLoobricate) {
        setActiveLoobricate(data);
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
    if (!user.isAnonymous && user.userId && !user.userId.startsWith('anon-') && user.pseudonym) {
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
    const updatedLoobricates = user.connectedLoobricates.map(l => {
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

    setUser({
      ...user,
      connectedLoobricates: updatedLoobricates
    });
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

  if (isLoading) {
    return <LoadingState type="full" message="Loading profile..." isLoading={true} />;
  }

  return (
    <div className="profile-container">
      {/* User Profile Header */}
      <section className="profile-header">
        <div className="profile-header-content">
          <h1 className="profile-pseudonym">{user.pseudonym || 'Anonymous'}</h1>
          
          {/* Connected Loobricates */}
          <div className="connected-loobricates-container">
            <h2 className="section-title">Connected Loobricates</h2>
            <div className="loobricates-grid">
              {connectedLoobricates.map((loobricate) => (
                <div
                  key={loobricate.id}
                  className="loobricate-card"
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
                  <div className="loobricate-avatar">
                    {loobricate.profilePhoto ? (
                      <img 
                        src={loobricate.profilePhoto} 
                        alt={loobricate.name} 
                        loading="lazy"
                      />
                    ) : (
                      <div className="loobricate-avatar-placeholder">
                        {loobricate.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="loobricate-name">
                    {loobricate.name}
                    {loobricate.admins && 
                     Array.isArray(loobricate.admins) && 
                     user.userId && 
                     loobricate.admins.some(adminId => adminId === user.userId) && (
                      <span className="admin-badge">Admin</span>
                    )}
                  </div>
                </div>
              ))}
              {connectedLoobricates.length === 0 && (
                <div className="empty-loobricates">
                  <p>No connected loobricates yet</p>
                  <button 
                    className="add-loobricate-btn"
                    onClick={() => setView('AddEntry')}
                  >
                    <FaPlus /> Add Your First Loobricate
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="profile-content-container">
        <section className="recent-discoveries-section">
          <h2 className="section-title">Recent Discoveries</h2>
          {recentDiscoveries.length > 0 ? (
            <div className="discoveries-list">
              {recentDiscoveries.map((discovery) => (
                <div key={discovery.id} className="discovery-card">
                  <div className="discovery-content">
                    <h3>{discovery.title}</h3>
                    <p className="discovery-date">
                      {new Date(discovery.dateVisited).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="discovery-actions">
                    <button 
                      className="action-btn map-btn"
                      onClick={() => toggleView && toggleView("Map")}
                      aria-label="View on map"
                    >
                      <FaMapMarkerAlt /> Map
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <p>You have no recent discoveries yet.</p>
              <button 
                className="explore-btn"
                onClick={() => toggleView && toggleView("Map")}
              >
                Explore Map
              </button>
            </div>
          )}
        </section>

        {/* Entries Section */}
        <section className="entries-section">
          <div className="section-header">
            <h2 className="section-title">Your Entries</h2>
            <div className="filter-controls">
              <button
                onClick={() => setSortOrder(prev => prev === 'newest' ? 'oldest' : 'newest')}
                className="sort-control"
                aria-label="Toggle sort order"
              >
                <FaSort /> {sortOrder === 'newest' ? 'Newest' : 'Oldest'}
              </button>
              <div className="filter-dropdown">
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="filter-select"
                  aria-label="Filter by type"
                >
                  <option value="all">All Types</option>
                  <option value="venue">Venues</option>
                  <option value="talent">Talent</option>
                  <option value="gear">Gear</option>
                </select>
                <FaFilter className="filter-icon" />
              </div>
            </div>
          </div>

          {isEntriesLoading ? (
            <div className="loading-state">
              <div className="loading-spinner"></div>
              <p>Loading entries...</p>
            </div>
          ) : getFilteredAndSortedEntries().length > 0 ? (
            <div className="entries-grid">
              {getFilteredAndSortedEntries().map((entry) => (
                <div key={entry.id} className="entry-card">
                  <div className="entry-header">
                    <div className="entry-type-badge">{entry.offeringType}</div>
                    <button
                      className="edit-btn"
                      onClick={() => {
                        setEditingEntry(entry);
                        setIsEditModalOpen(true);
                      }}
                      aria-label={`Edit ${entry.title}`}
                    >
                      <FaEdit />
                    </button>
                  </div>
                  
                  {entry.photos && entry.photos.length > 0 ? (
                    <div className="entry-image">
                      <img src={entry.photos[0]} alt={entry.title} />
                    </div>
                  ) : (
                    <div className="entry-image-placeholder">
                      <FaImage />
                    </div>
                  )}
                  
                  <div className="entry-details">
                    <h3 className="entry-title">{entry.title}</h3>
                    <p className="entry-description">{entry.description}</p>
                    
                    {entry.location && (
                      <div className="entry-location">
                        <FaMapMarkerAlt />
                        <span>
                          {typeof entry.location === 'string' 
                            ? entry.location 
                            : `${entry.location.lat.toFixed(4)}, ${entry.location.lon.toFixed(4)}`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <p>You haven't created any entries yet.</p>
              <button 
                className="add-entry-btn"
                onClick={() => setView('AddEntry')}
              >
                <FaPlus /> Create Your First Entry
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Floating Companion Interaction Bar */}
      <div className="companion-interaction-bar" role="complementary" aria-label="Companion interaction">
        <div className="companion-interaction-content">
          <div className="interaction-info">
            <h3>Share With Your Companions</h3>
            <p>Help your companions understand you better</p>
          </div>
          <div className="interaction-actions">
            <button 
              className="dump-btn"
              onClick={() => setShowDailyDumpModal(true)}
              aria-label="Share thoughts with companions"
            >
              Unload Your Mind
            </button>
            
            <button 
              className={`quest-btn ${!hasDumpedToday ? 'disabled' : ''}`}
              onClick={() => hasDumpedToday && setShowDailyQuestModal(true)}
              disabled={!hasDumpedToday}
              aria-label="View daily quest"
              title={!hasDumpedToday ? "You need to share your thoughts first" : "View your daily quest"}
            >
              Daily Quest
              {!hasDumpedToday && <span className="quest-tooltip">Share thoughts first</span>}
            </button>
          </div>
        </div>
      </div>

      {/* Modals */}
      {showDailyDumpModal && (
        <DailyDump 
          isOpen={showDailyDumpModal}
          onClose={() => setShowDailyDumpModal(false)}
          onDumpComplete={() => {
            setHasDumpedToday(true);
            setShowDailyDumpModal(false);
          }}
        />
      )}

      {showDailyQuestModal && (
        <DailyQuest 
          hasDumpedToday={hasDumpedToday}
          onOpenDump={() => setShowDailyDumpModal(true)}
          onClose={() => setShowDailyQuestModal(false)}
        />
      )}

      {isEditModalOpen && editingEntry && (
        <EditEntryModal
          entry={editingEntry}
          onClose={() => {
            setIsEditModalOpen(false);
            setEditingEntry(null);
          }}
          onSubmit={handleEditSubmit}
          isUpdating={isUpdating}
        />
      )}

      {showLoobricateModal && selectedLoobricate && (
        <LoobricateProfile
          loobricate={selectedLoobricate}
          onClose={handleModalClose}
          isAdmin={selectedLoobricate.admins?.includes(user.userId || '')}
          onUpdate={handleLoobricateUpdate}
        />
      )}
    </div>
  );
};

