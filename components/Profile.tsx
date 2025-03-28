'use client';

import React, { useEffect, useState, useCallback, FC, useMemo } from 'react';
import './Profile.css';
import { LoobricateProfile } from './LoobricateProfile';
import { LoobricateAdminPanel } from './LoobricateAdminPanel';
import { useGlobalState } from './GlobalStateContext';
import type { GlobalState, User, Companion } from './GlobalStateContext';
import type { Loobricate } from './GlobalStateContext';
import type { LoobricateData } from '../types/loobricate';
import { DailyDump } from './DailyDump';
import { DailyQuest } from './DailyQuest';
import { VibeEntity } from './VibeEntity';
import { FaImage, FaMapMarkerAlt, FaSort, FaFilter, FaPlus, FaEdit } from 'react-icons/fa';
import { uploadImage } from '../lib/supabase/client';
import { EditEntryModal } from './EditEntryModal';
import { ErrorBoundary, useErrorHandler } from './ErrorBoundary';
import { LoadingState } from './LoadingState';
import { ViewType } from './HomePage';
import { SendOmiUpdate } from './SendOmiUpdate';
import CompanionManager from './CompanionManager';
import { useVirtualizer } from '@tanstack/react-virtual';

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
  const globalState = useGlobalState() as GlobalState;
  const { user, setUser, setView } = globalState;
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

  // Add state for edit modal
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isEntriesLoading, setIsEntriesLoading] = useState(false);

  // Add this new state for the SendOmiUpdate modal
  const [showOmiUpdateModal, setShowOmiUpdateModal] = useState(false);
  // Add state for CompanionManager modal
  const [showCompanionManager, setShowCompanionManager] = useState(false);

  // Add ref for virtualization
  const parentRef = React.useRef<HTMLDivElement>(null);

  const { error, isLoading, handleError } = useErrorHandler(async () => {
    const response = await fetch('/api/entries');
    if (!response.ok) {
      throw new Error('Failed to fetch entries');
    }
    const data = await response.json();
    setEntries(data.entries);
  });

  // Add function to refresh entries
  const refreshEntries = useCallback(async (force = false) => {
    if (user.isAnonymous || !user.userId || user.userId.startsWith('anon-') || !user.pseudonym) return;
    
    // Skip refresh if we're already loading data unless forced
    if (isEntriesLoading && !force) return;
    
    try {
      setIsEntriesLoading(true);
      const response = await fetch(`/api/user-listings?pseudonym=${encodeURIComponent(user.pseudonym)}`, {
        // Add cache control headers to leverage browser caching
        headers: {
          'Cache-Control': force ? 'no-cache' : 'max-age=60'
        }
      });
      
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
  }, [user.isAnonymous, user.userId, user.pseudonym, isEntriesLoading]);

  // Add effect to refresh entries periodically with a longer interval
  useEffect(() => {
    // Only fetch and set up polling if the profile is actively being viewed
    if (user.isAnonymous || !user.userId || user.userId.startsWith('anon-') || !user.pseudonym) return;

    // Initial refresh
    refreshEntries(true);

    // Set up periodic refresh every 2 minutes instead of 30 seconds
    // This reduces API calls significantly while keeping data reasonably fresh
    const refreshInterval = setInterval(() => refreshEntries(), 120000);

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

  // Memoize filtered and sorted entries
  const filteredAndSortedEntries = useMemo(() => {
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

  // Setup virtualization
  const rowVirtualizer = useVirtualizer({
    count: filteredAndSortedEntries.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 300, // Estimated height of each card
    overscan: 5, // Number of items to render outside of the visible area
  });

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

  // Add a helper function to get the user join date
  const getUserJoinDate = () => {
    // If we haven't loaded initial data yet, return placeholder
    if (!hasLoadedInitialData) return '...';
    
    // For anonymous users, return current date
    if (user.isAnonymous) return new Date().toLocaleDateString();
    
    // For logged in users, use the date of their first entry or current date as fallback
    if (entries && entries.length > 0) {
      const oldestEntry = [...entries].sort((a, b) => 
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      )[0];
      return new Date(oldestEntry.createdAt).toLocaleDateString();
    }
    
    // If no entries, use current date minus 1 month as an approximation
    const approxDate = new Date();
    approxDate.setMonth(approxDate.getMonth() - 1);
    return approxDate.toLocaleDateString();
  };

  // Add function to handle companion selection
  const handleCompanionSelect = async (companion: Companion) => {
    try {
      console.log('Profile: Setting active companion:', companion.name);
      
      // Use the global state to update the active companion
      await globalState.setActiveCompanion(companion);
      
      console.log('Profile: Successfully set active companion:', companion.name);
      return Promise.resolve();
    } catch (error) {
      console.error('Profile: Error setting active companion:', error);
      return Promise.reject(error);
    }
  };

  if (isLoading) {
    return <LoadingState type="full" message="Loading profile..." isLoading={true} />;
  }

  return (
    <div className="profile-container scroll-enabled">
      {/* User Profile Header */}
      <section className="profile-header">
        <div className="profile-header-content">
          <h1 className="profile-pseudonym">{user.pseudonym || 'Anonymous'}</h1>
          <p className="text-sm text-center text-gray-300 mb-4">
            {user.isAnonymous 
              ? 'Viewing as guest' 
              : `Loobricating since ${getUserJoinDate()}`
            }
          </p>
        </div>
      </section>

      {/* Main Content - Updated responsive layout */}
      <div className="profile-content-container">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Column 1: Main Content */}
          <div className="space-y-6 md:col-span-2 order-2 md:order-1">
            {/* My Camps Section */}
            <section className="profile-section">
              <h2 className="section-title flex items-center gap-2">
                <span>👥</span> My Camps
              </h2>
              
              {/* Camps list - Updated grid for better mobile display */}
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
                            className="w-16 h-16 object-cover rounded-full"
                          />
                        ) : (
                          <div className="loobricate-avatar-placeholder w-16 h-16">
                            {loobricate.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="loobricate-name text-center">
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
                  
                {/* Add new camp button - Updated for better mobile touch target */}
                <div 
                  className="loobricate-card add-card"
                  onClick={() => setView('AddEntry')}
                  role="button"
                  tabIndex={0}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setView('AddEntry');
                    }
                  }}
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
            
            {/* Recent Discoveries Section - Updated for better mobile display */}
            <section className="profile-section">
              <h2 className="section-title flex items-center gap-2">
                <span>✨</span> Recent Discoveries
              </h2>
              
              {recentDiscoveries && recentDiscoveries.length > 0 ? (
                <div className="discoveries-grid">
                  {recentDiscoveries.map((discovery, index) => (
                    <div key={index} className="discovery-card">
                      <div className="discovery-title text-lg font-medium">
                        {discovery.title || discovery.name || 'Unnamed Discovery'}
                      </div>
                      <div className="discovery-type text-xs text-gray-400 mb-2">
                        {discovery.type || 'Location'}
                      </div>
                      <div className="discovery-description text-sm text-gray-300 line-clamp-2">
                        {discovery.description || 'No description available'}
                      </div>
                      <div className="discovery-date text-xs text-gray-500 mt-2">
                        Discovered: {new Date(discovery.discoveredAt || discovery.createdAt || Date.now()).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-discoveries text-center py-8">
                  <p className="text-gray-400">No discoveries yet</p>
                  <p className="text-sm text-gray-500 mt-2">
                    Explore to discover amazing communities, art, and events!
                  </p>
                  <button 
                    className="mt-4 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-200 text-sm transition-colors"
                    onClick={() => setView('Map')}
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
          </div>
          
          {/* Column 2: Sidebar Panels - Updated for better mobile display */}
          <div className="space-y-6 order-1 md:order-2">
            {/* Combined Memory, Companions & Integrations Section */}
            <section className="memory-companions-section profile-section">
              <h2 className="section-title flex items-center gap-2">
                <span>🧠</span> Memory & Companions
              </h2>
              
              {/* Memory Bank Access - Updated for better mobile touch targets */}
              <div className="mb-5">
                <div className="p-3 bg-gray-800/50 rounded-lg mb-4">
                  <p className="text-gray-300 mb-2">Access your personal and shared memories from various sources.</p>
                  
                  <div className="buttons-container flex flex-col sm:flex-row gap-2 mt-3">
                    <button 
                      className="daily-dump-button flex-1 px-3 py-3 rounded-lg bg-purple-700 hover:bg-purple-600 text-white text-sm font-medium transition-colors"
                      onClick={() => setShowDailyDumpModal(true)}
                      disabled={isLoading}
                    >
                      Unload Your Mind
                    </button>
                    <button 
                      className="daily-quest-button flex-1 px-3 py-3 rounded-lg bg-blue-700 hover:bg-blue-600 text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() => setShowDailyQuestModal(true)}
                      disabled={isLoading || hasDumpedToday}
                    >
                      Daily Quest {hasDumpedToday ? '(✓)' : ''}
                    </button>
                  </div>
                </div>
                
                <div className="memory-stats grid grid-cols-2 gap-3 mb-5">
                  <div className="stat-card p-3 bg-gray-800/30 rounded-lg text-center">
                    <div className="stat-value text-xl font-bold text-gray-200">
                      {entries.length}
                    </div>
                    <div className="stat-label text-xs text-gray-400">
                      Memories Stored
                    </div>
                  </div>
                  <div className="stat-card p-3 bg-gray-800/30 rounded-lg text-center">
                    <div className="stat-value text-xl font-bold text-gray-200">
                      {recentDiscoveries.length}
                    </div>
                    <div className="stat-label text-xs text-gray-400">
                      Recent Discoveries
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Companions Section - Updated for better mobile display */}
              <div className="border-t border-gray-800 pt-5 mb-5">
                <h3 className="text-lg font-medium text-gray-200 mb-3 flex items-center gap-2">
                  <span>👤</span> Companions
                </h3>
                
                <div className="p-3 bg-gray-800/50 rounded-lg mb-4">
                  <p className="text-gray-300 mb-2">Your companions can access your shared memories and help guide your journey.</p>
                  <p className="text-xs text-gray-400">
                    Companions can assist with discovery, memory organization, and more.
                  </p>
                </div>
                
                <button 
                  onClick={() => setShowCompanionManager(true)}
                  className="w-full text-center py-3 px-4 bg-gray-700 hover:bg-gray-600 border border-gray-600 rounded-lg text-gray-200 text-sm font-medium transition-colors"
                >
                  Manage Companions
                </button>
              </div>
              
              {/* Omi Integration Section - Updated for better mobile display */}
              <div className="border-t border-gray-800 pt-5">
                <h3 className="text-lg font-medium text-gray-200 mb-3 flex items-center gap-2">
                  <span>🎙️</span> Omi Integration
                </h3>
                
                <div className="bg-gray-800/50 p-3 rounded-lg mb-3">
                  <p className="text-sm text-gray-300 mb-2">
                    Connect Omi to enhance your Memory Bank with:
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-gray-300">
                    <li>Create permanent memories in your Omi account</li>
                    <li>Send real-time updates to your Omi device</li>
                    <li>Sync important information between platforms</li>
                  </ul>
                </div>
                
                <div className="space-y-3">
                  <button 
                    onClick={() => setShowOmiUpdateModal(true)}
                    className="w-full py-3 px-4 rounded-lg text-sm font-medium flex items-center justify-center gap-2 bg-pink-700 hover:bg-pink-600 text-white transition-colors"
                  >
                    <span>🔄</span> Send Update or Create Memory
                  </button>
                  
                  <a 
                    href="https://docs.omi.me/docs/developer/apps/Introduction"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-center w-full py-3 px-4 rounded-lg text-sm font-medium bg-gray-700 hover:bg-gray-600 text-gray-200 transition-colors"
                  >
                    Learn About Omi Integration
                  </a>
                </div>
              </div>
            </section>
          </div>
        </div>
        
        {/* User Entries / Offerings Section - Updated for better mobile display */}
        <section className="profile-section mt-6">
          <div className="section-header flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
            <h2 className="section-title flex items-center gap-2">
              <span>🔄</span> My Offerings
            </h2>
            <div className="entry-controls flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="filter-select bg-gray-800 text-white rounded px-3 py-2 text-sm border border-gray-700 w-full sm:w-auto"
              >
                <option value="all">All Types</option>
                <option value="gear">Gear</option>
                <option value="venue">Venue</option>
                <option value="talent">Talent</option>
              </select>
              <button
                onClick={() => setSortOrder(sortOrder === 'newest' ? 'oldest' : 'newest')}
                className="sort-button flex items-center justify-center bg-gray-800 hover:bg-gray-700 text-white rounded px-3 py-2 text-sm border border-gray-700 w-full sm:w-auto"
              >
                <FaSort className="mr-1" />
                {sortOrder === 'newest' ? 'Newest' : 'Oldest'}
              </button>
            </div>
          </div>

          {/* Entries list - Optimized for performance */}
          {isEntriesLoading ? (
            <div className="loading-container py-8 flex justify-center">
              <div className="loading-spinner"></div>
            </div>
          ) : entries.length > 0 ? (
            <div 
              ref={parentRef}
              className="entries-grid-container"
              style={{
                height: '600px', // Fixed height for the container
                overflow: 'auto',
                position: 'relative',
              }}
            >
              <div
                style={{
                  height: `${rowVirtualizer.getTotalSize()}px`,
                  width: '100%',
                  position: 'relative',
                }}
              >
                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                  const entry = filteredAndSortedEntries[virtualRow.index];
                  return (
                    <div
                      key={entry.id}
                      className="entry-card"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                    >
                      <div className="entry-header flex justify-between items-start">
                        <div>
                          <h3 className="entry-title mb-1">{entry.title}</h3>
                          <span className="entry-type-badge">
                            {entry.offeringType}
                          </span>
                        </div>
                        <button
                          className="edit-btn p-2 hover:bg-gray-700 rounded-full transition-colors"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingEntry(entry);
                            setIsEditModalOpen(true);
                          }}
                          aria-label="Edit entry"
                        >
                          <FaEdit />
                        </button>
                      </div>
                      
                      <div className="entry-image aspect-video">
                        {entry.photos && entry.photos.length > 0 ? (
                          <img
                            src={entry.photos[0]}
                            alt={entry.title}
                            loading="lazy"
                            className="w-full h-full object-cover rounded-lg"
                            decoding="async"
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                            onError={(e) => {
                              const target = e.target as HTMLImageElement;
                              target.src = '/placeholder-image.jpg'; // Add a placeholder image
                            }}
                          />
                        ) : (
                          <div className="entry-image-placeholder w-full h-full flex items-center justify-center bg-gray-800 rounded-lg">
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
                            <FaMapMarkerAlt className="mr-1" />
                            <span>{typeof entry.location === 'string' ? entry.location : 'Mapped location'}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="empty-offerings text-center py-8">
              <p className="text-gray-400">No offerings yet</p>
              <p className="text-sm text-gray-500 mt-2">
                Share your skills, gear, or venues with the community!
              </p>
              <button 
                className="mt-4 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-200 text-sm transition-colors"
                onClick={() => setView('AddEntry')}
              >
                <FaPlus className="inline mr-2" /> Add Offering
              </button>
            </div>
          )}
        </section>
      </div>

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
          hasDumpedToday={hasDumpedToday}
          onOpenDump={() => {
            setShowDailyQuestModal(false);
            setShowDailyDumpModal(true);
          }}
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

      {showOmiUpdateModal && (
        <SendOmiUpdate
          isOpen={showOmiUpdateModal}
          onClose={() => setShowOmiUpdateModal(false)}
        />
      )}

      {showCompanionManager && (
        <CompanionManager
          isOpen={showCompanionManager}
          onClose={() => setShowCompanionManager(false)}
          onSelect={handleCompanionSelect}
        />
      )}
    </div>
  );
};

