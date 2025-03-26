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
  const refreshEntries = useCallback(async (retryCount = 0) => {
    if (user.isAnonymous || !user.userId || user.userId.startsWith('anon-') || !user.pseudonym) return;
    
    try {
      setIsEntriesLoading(true);
      const response = await fetch(`/api/user-listings?pseudonym=${encodeURIComponent(user.pseudonym)}`);
      
      if (response.status === 500 && retryCount < 3) {
        // Retry with exponential backoff on server error
        console.log(`Retrying fetch entries (attempt ${retryCount + 1})...`);
        setTimeout(() => refreshEntries(retryCount + 1), 1000 * Math.pow(2, retryCount));
        return;
      }
      
      if (!response.ok) {
        throw new Error(`Failed to fetch user entries: ${response.status} ${response.statusText}`);
      }
      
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

  // Handle view change with proper validation
  const handleViewChange = useCallback((newView: string) => {
    // Validate view before changing
    const validViews = ['Map', 'MemoryBank', 'AddEntry', 'Companions'];
    if (validViews.includes(newView)) {
      console.log(`Changing view to: ${newView}`);
      setView(newView);
    } else {
      console.error(`Invalid view requested: ${newView}`);
      setErrorMessage(`Cannot navigate to ${newView}`);
    }
  }, [setView]);

  if (isLoading) {
    return <LoadingState type="full" message="Loading profile..." isLoading={true} />;
  }

  return (
    <div className="profile-container">
      {/* User Profile Header */}
      <section className="profile-header">
        <div className="profile-header-content">
          <h1 className="profile-pseudonym">{user.pseudonym || 'Anonymous'}</h1>
          <p className="text-sm text-center text-gray-300 mb-4">
            {user.isAnonymous 
              ? 'Viewing as guest' 
              : `Loobricating since ${new Date(user.createdAt || Date.now()).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' })}`
            }
          </p>
          
          {/* Action Buttons */}
          <div className="buttons-container">
            <button 
              className="daily-dump-button"
              onClick={() => setShowDailyDumpModal(true)}
              disabled={isLoading || isEntriesLoading}
              aria-label="Unload your mind"
            >
              <span className="button-text">Unload Your Mind</span>
            </button>
            <button 
              className="daily-quest-button"
              onClick={() => setShowDailyQuestModal(true)}
              disabled={isLoading || isEntriesLoading || hasDumpedToday}
              aria-label="Daily quest"
            >
              <span className="button-text">Daily Quest {hasDumpedToday ? '(Done)' : ''}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Content - 2-column layout on larger screens */}
      <div className="profile-content-container md:grid md:grid-cols-3 md:gap-6 p-4">
        {/* Column 1: Camps & Loobricates */}
        <div className="md:col-span-2 space-y-6">
          {/* My Camps Section */}
          <section className="profile-section">
            <h2 className="section-title flex items-center gap-2">
              <span role="img" aria-hidden="true">👥</span> My Camps
            </h2>
            
            {/* Camps list */}
            <div className="loobricates-grid">
              {connectedLoobricates
                .filter(loobricate => loobricate.type === 'community' || loobricate.type === 'venue')
                .map((loobricate) => (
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
                    <div className="loobricate-avatar mb-2">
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
                    <div className="text-xs text-gray-400 mt-1 text-center">
                      {loobricate.type === 'community' ? 'Community' : 'Venue'}
                    </div>
                  </div>
                ))}
                
              {/* Add new camp button */}
              <div 
                className="loobricate-card add-card"
                onClick={() => handleViewChange('AddEntry')}
                role="button"
                tabIndex={0}
                onKeyPress={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    handleViewChange('AddEntry');
                  }
                }}
                aria-label="Add a new camp"
              >
                <div className="add-icon text-2xl mb-2">
                  <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                  </svg>
                </div>
                <div className="font-medium">Add Camp</div>
                <div className="text-xs text-gray-400 mt-1">Join or create a community</div>
              </div>
            </div>
          </section>
          
          {/* Recent Discoveries Section */}
          <section className="profile-section">
            <h2 className="section-title flex items-center gap-2">
              <span role="img" aria-hidden="true">✨</span> Recent Discoveries
            </h2>
            
            {recentDiscoveries && recentDiscoveries.length > 0 ? (
              <div className="discoveries-grid">
                {recentDiscoveries.map((discovery, index) => (
                  <div key={index} className="discovery-card">
                    <div className="discovery-title">
                      {discovery.title || discovery.name || 'Unnamed Discovery'}
                    </div>
                    <div className="discovery-type text-xs text-gray-400 mb-2">
                      {discovery.type || 'Location'}
                    </div>
                    <div className="discovery-description text-sm text-gray-300">
                      {discovery.description || 'No description available'}
                    </div>
                    <div className="discovery-date text-xs text-gray-500 mt-2">
                      Discovered: {new Date(discovery.discoveredAt || discovery.createdAt || Date.now()).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-discoveries">
                <p className="text-gray-400">No discoveries yet</p>
                <p className="text-sm text-gray-500 mt-2">
                  Explore to discover amazing communities, art, and events!
                </p>
                <button 
                  className="mt-4 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-200 text-sm transition-colors"
                  onClick={() => handleViewChange('Map')}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="inline mr-2 h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                    <circle cx="12" cy="10" r="3"></circle>
                  </svg> 
                  Explore Map
                </button>
              </div>
            )}
          </section>
          
          {/* User Entries / Offerings Section */}
          <section className="profile-section">
            <div className="section-header flex justify-between items-center mb-4">
              <h2 className="section-title flex items-center gap-2">
                <span role="img" aria-hidden="true">🔄</span> My Offerings
              </h2>
              <div className="entry-controls flex gap-2">
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="filter-select bg-gray-800 text-white rounded px-2 py-1 text-sm border border-gray-700"
                  aria-label="Filter by offering type"
                >
                  <option value="all">All Types</option>
                  <option value="gear">Gear</option>
                  <option value="venue">Venue</option>
                  <option value="talent">Talent</option>
                </select>
                <button
                  onClick={() => setSortOrder(sortOrder === 'newest' ? 'oldest' : 'newest')}
                  className="sort-button flex items-center bg-gray-800 hover:bg-gray-700 text-white rounded px-2 py-1 text-sm border border-gray-700"
                  aria-label={`Sort by ${sortOrder === 'newest' ? 'oldest' : 'newest'} first`}
                >
                  <FaSort className="mr-1" />
                  {sortOrder === 'newest' ? 'Newest' : 'Oldest'}
                </button>
              </div>
            </div>

            {/* Entries list */}
            {isEntriesLoading ? (
              <div className="loading-container py-8 flex justify-center">
                <div className="loading-spinner" aria-label="Loading offerings"></div>
              </div>
            ) : getFilteredAndSortedEntries().length > 0 ? (
              <div className="entries-grid">
                {getFilteredAndSortedEntries().map(entry => (
                  <div key={entry.id} className="entry-card">
                    <div className="entry-header flex justify-between items-start">
                      <div>
                        <h3 className="entry-title mb-1">{entry.title}</h3>
                        <span className="entry-type-badge">
                          {entry.offeringType}
                        </span>
                      </div>
                      <button
                        className="edit-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingEntry(entry);
                          setIsEditModalOpen(true);
                        }}
                        aria-label={`Edit ${entry.title}`}
                      >
                        <FaEdit />
                      </button>
                    </div>
                    
                    <div className="entry-image">
                      {entry.photos && entry.photos.length > 0 ? (
                        <img
                          src={entry.photos[0]}
                          alt={entry.title}
                          loading="lazy"
                        />
                      ) : (
                        <div className="entry-image-placeholder w-full h-full flex items-center justify-center">
                          <FaImage className="text-3xl text-gray-600" />
                        </div>
                      )}
                    </div>
                    
                    <div className="entry-details p-3">
                      <p className="entry-description text-sm text-gray-300 line-clamp-2">
                        {entry.description}
                      </p>
                      {entry.location && (
                        <div className="entry-location mt-2 flex items-center text-xs text-gray-400">
                          <FaMapMarkerAlt className="mr-1 flex-shrink-0" />
                          <span className="truncate">{typeof entry.location === 'string' ? entry.location : 'Mapped location'}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-offerings">
                <p className="text-gray-400">No offerings yet</p>
                <p className="text-sm text-gray-500 mt-2">
                  Share your skills, gear, or venues with the community!
                </p>
                <button 
                  className="mt-4 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-200 text-sm transition-colors"
                  onClick={() => handleViewChange('AddEntry')}
                >
                  <FaPlus className="inline mr-2" /> Add Offering
                </button>
              </div>
            )}
          </section>
        </div>
        
        {/* Column 2: Memory Access & Integrations */}
        <div className="mt-6 md:mt-0">
          {/* Memory Bank Access */}
          <section className="memory-bank-section profile-section mb-6">
            <h2 className="section-title flex items-center gap-2">
              <span role="img" aria-hidden="true">🧠</span> Memory Access
            </h2>
            
            <div className="p-3 bg-gray-800/50 rounded-lg mb-4">
              <p className="text-gray-300 mb-2">Access your personal and shared memories from various sources.</p>
              
              <button 
                onClick={() => handleViewChange('MemoryBank')}
                className="w-full text-center py-3 px-4 bg-gray-700 hover:bg-gray-600 rounded-lg text-white font-medium mb-3 transition-colors"
              >
                View Memory Bank
              </button>
              
              <p className="text-xs text-gray-400">
                Your Memory Bank contains your personal thoughts, discoveries, and shared pod memories.
              </p>
            </div>
            
            <div className="memory-stats grid grid-cols-2 gap-3">
              <div className="stat-card">
                <div className="stat-value text-xl font-bold text-gray-200">
                  {entries.length}
                </div>
                <div className="stat-label text-xs text-gray-400">
                  Memories Stored
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-value text-xl font-bold text-gray-200">
                  {recentDiscoveries.length}
                </div>
                <div className="stat-label text-xs text-gray-400">
                  Recent Discoveries
                </div>
              </div>
            </div>
          </section>
          
          {/* Companion Information Section */}
          <section className="companions-section profile-section mb-6">
            <h2 className="section-title flex items-center gap-2">
              <span role="img" aria-hidden="true">👤</span> Companions
            </h2>
            
            <div className="p-3 bg-gray-800/50 rounded-lg mb-4">
              <p className="text-gray-300 mb-2">Your companions can access your shared memories and help guide your journey.</p>
              <p className="text-xs text-gray-400">
                Companions can assist with discovery, memory organization, and more.
              </p>
            </div>
            
            <button 
              onClick={() => handleViewChange('Companions')}
              className="w-full text-center py-2 px-4 bg-gray-700 hover:bg-gray-600 border border-gray-600 rounded-lg text-gray-200 text-sm font-medium transition-colors"
            >
              Manage Companions
            </button>
          </section>
          
          {/* Omi Integration Section - Compact Version */}
          <section className="omi-integration-section profile-section">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <span role="img" aria-hidden="true">🎙️</span> Omi Integration
              </h2>
              <button 
                className="text-gray-300 hover:text-gray-100 text-xs"
                onClick={() => setShowDiscoveryHint(!showDiscoveryHint)}
                aria-label={showDiscoveryHint ? 'Hide connection instructions' : 'Show connection instructions'}
              >
                {showDiscoveryHint ? 'Hide' : 'How to connect'}
              </button>
            </div>
            
            {showDiscoveryHint && (
              <div className="bg-gray-800/50 p-3 rounded-lg mb-3 text-xs">
                <ol className="list-decimal pl-4 space-y-1 text-gray-300">
                  <li>Open Omi app → Settings → Integrations</li>
                  <li>Select "Custom Webhook"</li>
                  <li>Enter the webhook URL below</li>
                </ol>
              </div>
            )}
            
            <div className="space-y-2">
              <div className="flex">
                <code className="flex-grow bg-gray-800/70 p-2 rounded-l text-xs font-mono overflow-x-auto whitespace-nowrap">
                  {process.env.NEXT_PUBLIC_APP_URL ? `${process.env.NEXT_PUBLIC_APP_URL}/api/omi-webhook` : 'https://www.loob.life/api/omi-webhook'}
                </code>
                <button 
                  onClick={() => {
                    const url = process.env.NEXT_PUBLIC_APP_URL 
                      ? `${process.env.NEXT_PUBLIC_APP_URL}/api/omi-webhook`
                      : 'https://www.loob.life/api/omi-webhook';
                    
                    navigator.clipboard.writeText(url);
                    setErrorMessage('Webhook URL copied!');
                    setTimeout(() => setErrorMessage(null), 2000);
                  }}
                  className="bg-gray-700 hover:bg-gray-600 rounded-r px-3 text-xs"
                  aria-label="Copy webhook URL"
                >
                  Copy
                </button>
              </div>
              <p className="text-xs text-gray-400">
                Connect Omi to store pod memories in your Memory Bank.
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* Error Message Display */}
      {errorMessage && (
        <div className="error-message">
          {errorMessage}
          <button 
            onClick={() => setErrorMessage(null)} 
            className="close-button"
            aria-label="Close error message"
          >
            ×
          </button>
        </div>
      )}

      {/* Modals */}
      {showDailyDumpModal && (
        <DailyDump 
          onClose={() => setShowDailyDumpModal(false)} 
          onDumpComplete={() => {
            setShowDailyDumpModal(false);
            setHasDumpedToday(true);
            refreshEntries();
          }}
          isOpen={showDailyDumpModal}
        />
      )}

      {showDailyQuestModal && (
        <DailyQuest 
          onClose={() => setShowDailyQuestModal(false)} 
          isOpen={showDailyQuestModal} 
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

