'use client';

import Link from 'next/link';
import React, { useEffect, useState, useCallback, FC, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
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
import { LoadingState } from './LoadingState';
import { ViewType } from './HomePage';
import { SendOmiUpdate } from './SendOmiUpdate';
import { FEATURES } from '@/lib/featureFlags';
import CompanionManager from './CompanionManager';
import AvatarCustomizer from './AvatarCustomizer';
import CompanionCustomizer from './CompanionCustomizer';
import CompanionSprite from './CompanionSprite';
import TrustStanding, { type TrustStandingData } from './TrustStanding';
import ProfileNameEditor from './ProfileNameEditor';
import AvatarFigure from './AvatarFigure';
import { CREATURES, getCompanionById, normalizeCompanionIds } from '@/lib/companions';
import { DEFAULT_AVATAR, normalizeAvatar } from '@/lib/avatar';
import { useVirtualizer } from '@tanstack/react-virtual';
import HostEventModal, { readSavedHostEvents, type SavedHostEvent } from './HostEvent';

// Line icons for Profile section headers — match the picker's muted-line vocabulary.
type ProfileIconName = 'compass' | 'spark' | 'user' | 'mic' | 'refresh' | 'users' | 'star' | 'avatar';

const ProfileIcon: FC<{ name: ProfileIconName }> = ({ name }) => {
  const paths: Record<ProfileIconName, React.ReactNode> = {
    compass: (<><circle cx="12" cy="12" r="9" /><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" /></>),
    spark: (<><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /><circle cx="12" cy="12" r="3" /></>),
    user: (<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></>),
    mic: (<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" /></>),
    refresh: (<><path d="M21 12a9 9 0 1 1-2.64-6.36" /><polyline points="21 3 21 9 15 9" /></>),
    users: (<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.4 2.9-5.5 6.5-5.5s6.5 2.1 6.5 5.5" /><circle cx="17.5" cy="9.5" r="2.5" /><path d="M16 14.6c2.8.2 5.5 1.9 5.5 5.4" /></>),
    star: (<><path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4L12 3z" /></>),
    avatar: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="9.5" r="3" /><path d="M6.8 18.2c1-2 2.9-3 5.2-3s4.2 1 5.2 3" /></>)
  };
  return (
    <span className="profile-section-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {paths[name]}
      </svg>
    </span>
  );
};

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

// Add EntryCard component outside the main component
const EntryCard: FC<{
  entry: Entry;
  onEdit: (entry: Entry) => void;
}> = React.memo(({ entry, onEdit }) => (
  <div className="entry-card">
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
          onEdit(entry);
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
            target.src = '/placeholder-image.jpg';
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
));

EntryCard.displayName = 'EntryCard';

export const Profile: FC<ProfileProps> = ({ toggleView, setActiveLoobricate }) => {
  const globalState = useGlobalState() as GlobalState;
  const { user, setUser } = globalState;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [recentDiscoveries, setRecentDiscoveries] = useState<any[]>([]);
  const [routeMessage, setRouteMessage] = useState<string>('');
  const [showDailyDumpModal, setShowDailyDumpModal] = useState<boolean>(false);
  const [showDailyQuestModal, setShowDailyQuestModal] = useState(false);
  const [showHostEventModal, setShowHostEventModal] = useState(false);
  const [lastHostEvent, setLastHostEvent] = useState<SavedHostEvent | null>(null);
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

  useEffect(() => {
    const saved = readSavedHostEvents();
    if (saved[0]) setLastHostEvent(saved[0]);
  }, []);

  // Companion circle summary: shown for guests too, because it comes from local session state.
  const circleIds = useMemo(() => {
    const ids = normalizeCompanionIds(user.discoveredCompanions || []);
    if (user.activeCompanion) ids.unshift(user.activeCompanion);
    return Array.from(new Set(ids));
  }, [user.discoveredCompanions, user.activeCompanion]);
  const circleCompanions = useMemo(
    () => circleIds.map((id) => getCompanionById(id)).filter((c): c is (typeof CREATURES)[number] => !!c),
    [circleIds]
  );
  const walkingCompanion = useMemo(() => {
    const chosen = user.activeCompanion ? getCompanionById(user.activeCompanion) : undefined;
    return chosen && !chosen.isBaseCompanion ? chosen : null;
  }, [user.activeCompanion]);

  // Add this new state for SendOmiUpdate modal
  const [showOmiUpdateModal, setShowOmiUpdateModal] = useState(false);
  // Add state for CompanionManager modal
  const [showCompanionManager, setShowCompanionManager] = useState(false);
  // Avatar customizer (street-level explorer look)
  const [showAvatarCustomizer, setShowAvatarCustomizer] = useState(false);
  const [showCompanionCustomizer, setShowCompanionCustomizer] = useState(false);
  const [trust, setTrust] = useState<TrustStandingData | null>(null);
  const [trustPending, setTrustPending] = useState(false);
  const userAvatar = useMemo(() => normalizeAvatar(user.avatar), [user.avatar]);

  useEffect(() => {
    if (!user.userId || user.isAnonymous) {
      setTrust(null);
      setTrustPending(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    setTrustPending(true);
    (async () => {
      try {
        const agentsRes = await fetch('/api/loobrary/agents', { signal: controller.signal });
        if (!agentsRes.ok) return;
        const { agents } = await agentsRes.json();
        let mine = (agents || []).find((agent: { ownerId?: string }) => agent.ownerId === user.userId);
        if (!mine?.id) {
          const createdRes = await fetch('/api/loobrary/agents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              ownerId: user.userId,
              name: user.pseudonym || 'Loob explorer',
              companionId: user.activeCompanion || undefined,
            }),
          });
          if (createdRes.ok) {
            const created = await createdRes.json();
            mine = created.agent;
          }
        }
        if (!mine?.id) return;
        const detailRes = await fetch(`/api/loobrary/agents/${mine.id}`, { signal: controller.signal });
        if (!detailRes.ok) return;
        const detail = await detailRes.json();
        if (!cancelled) setTrust(detail.trust || null);
      } catch {
        /* profile still works without the trust strip */
      } finally {
        window.clearTimeout(timeout);
        if (!cancelled) setTrustPending(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [user.userId, user.isAnonymous, user.pseudonym, user.activeCompanion]);

  // Add ref for virtualization
  const parentRef = React.useRef<HTMLDivElement>(null);

  // Add cache state with request tracking
  const [entriesCache, setEntriesCache] = useState<{
    data: Entry[];
    timestamp: number;
    requestId: string;
  } | null>(null);
  const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes in milliseconds
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshTimeoutRef = useRef<NodeJS.Timeout | undefined>(undefined);

  // Add loading state
  const [isLoading, setIsLoading] = useState(false);

  // Add error state
  const [error, setError] = useState<Error | null>(null);

  // Add pagination state
  const ITEMS_PER_PAGE = 6;
  const [displayCount, setDisplayCount] = useState(ITEMS_PER_PAGE);

  // Add state to track if any modal is open
  const isAnyModalOpen = showDailyDumpModal || showDailyQuestModal || isEditModalOpen || 
                         showLoobricateModal || showOmiUpdateModal || showCompanionManager || showAvatarCustomizer;
  
  // Add effect to prevent body scrolling when modal is open
  useEffect(() => {
    if (isAnyModalOpen) {
      // Get current scroll position
      const scrollY = window.scrollY;
      
      // Save the original body styles
      const originalOverflow = document.body.style.overflow;
      const originalHeight = document.body.style.height;
      const originalPosition = document.body.style.position;
      const originalTop = document.body.style.top;
      const originalWidth = document.body.style.width;
      const originalTouchAction = document.body.style.touchAction;
      
      // Apply fixed positioning to prevent scrolling
      document.body.style.overflow = 'hidden';
      document.body.style.height = '100%';
      document.body.style.position = 'fixed';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = '100%';
      document.body.style.touchAction = 'none'; // Prevent touch scrolling on mobile
      
      // Add a class for potential CSS targeting
      document.body.classList.add('modal-open');
      
      return () => {
        // Restore original body styles when component unmounts or modal closes
        document.body.style.overflow = originalOverflow;
        document.body.style.height = originalHeight;
        document.body.style.position = originalPosition;
        document.body.style.top = originalTop;
        document.body.style.width = originalWidth;
        document.body.style.touchAction = originalTouchAction;
        document.body.classList.remove('modal-open');
        
        // Restore scroll position
        window.scrollTo(0, scrollY);
      };
    }
  }, [isAnyModalOpen]);

  // Add function to refresh entries with caching and request deduplication
  const refreshEntries = useCallback(async (force = false) => {
    // Temporarily disabled user listings fetch
    /*
    if (user.isAnonymous || !user.userId || user.userId.startsWith('anon-') || !user.pseudonym) return;
    
    // Generate a unique request ID
    const requestId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    // Skip if already refreshing unless forced
    if (isRefreshing && !force) {
      return;
    }
    
    // Check cache first
    const now = Date.now();
    if (entriesCache && !force && (now - entriesCache.timestamp) < CACHE_DURATION) {
      setEntries(entriesCache.data);
      return;
    }
    
    try {
      setIsRefreshing(true);
      setIsEntriesLoading(true);
      setIsLoading(true);
      setError(null);
      
      // Add timeout for fetch
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second timeout
      
      const response = await fetch(`/api/user-listings?pseudonym=${encodeURIComponent(user.pseudonym)}`, {
        headers: {
          'Cache-Control': force ? 'no-cache' : 'max-age=300', // 5 minutes cache
          'X-Request-ID': requestId // Add request ID for tracking
        },
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        console.warn(`Failed to fetch user entries: ${response.status} ${response.statusText}`);
        // Don't throw - use previous entries if available
        if (entriesCache?.data?.length) {
          setEntries(entriesCache.data);
        }
        return;
      }
      
      const data = await response.json();
      if (data.entries) {
        // Only update if this is still the most recent request
        if (!entriesCache || requestId === entriesCache.requestId) {
          setEntries(data.entries);
          setEntriesCache({
            data: data.entries,
            timestamp: now,
            requestId
          });
        }
      }
    } catch (error) {
      // Use cached entries if available
      if (entriesCache?.data?.length) {
        setEntries(entriesCache.data);
      }
      
      const err = error instanceof Error ? error : new Error('Failed to refresh entries');
      console.warn('Error refreshing entries:', err);
      
      // Only set error if it's not an abort error (which we caused with the timeout)
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setError(err);
      }
      
      // Don't show users transient network errors
      if (error instanceof TypeError && error.message.includes('Failed to fetch')) {
        setErrorMessage('Connection issue. Using cached data.');
      } else {
        setErrorMessage(err.message);
      }
    } finally {
      setIsRefreshing(false);
      setIsEntriesLoading(false);
      setIsLoading(false);
    }
    */
    
    // Use placeholder data instead of fetching
    console.log('User listings fetch disabled - using placeholders');
    setEntries([]);
    setIsRefreshing(false);
    setIsEntriesLoading(false);
    setIsLoading(false);
    
  }, [user.isAnonymous, user.userId, user.pseudonym, entriesCache, isRefreshing, CACHE_DURATION]);

  // Update effect to use longer interval and respect cache
  useEffect(() => {
    // Temporarily disabled refresh interval for user listings
    /*
    if (user.isAnonymous || !user.userId || user.userId.startsWith('anon-') || !user.pseudonym) return;

    // Clear any existing timeout
    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
    }

    // Initial refresh
    refreshEntries(true);

    // Set up periodic refresh every 5 minutes
    const refreshInterval = setInterval(() => {
      refreshEntries(false);
    }, CACHE_DURATION);

    return () => {
      clearInterval(refreshInterval);
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
    };
    */
    
    // Just call once to set empty entries
    refreshEntries(true);
    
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
          role: loobricate.role || (loobricate.admins?.some((value: any) => String(value) === String(user.userId)) ? 'admin' : 'member'),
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
                discoveredCompanions: data.user.discoveredCompanions || user.discoveredCompanions || [],
                avatar: user.avatar ?? { ...DEFAULT_AVATAR }
              });
            }
          }
          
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
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout
      
      const response = await fetch(`/api/daily-dumps/today?userId=${encodeURIComponent(user.userId)}`, {
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        console.warn(`Failed to check dump status: ${response.status} ${response.statusText}`);
        // Don't throw here, just set to false as a fallback
        setHasDumpedToday(false);
        return;
      }
      
      const data = await response.json();
      setHasDumpedToday(data?.hasDumped ?? false);
    } catch (error) {
      // Log error but don't show to user, fallback to not dumped
      console.warn('Error checking dump status:', error);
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
      discoveredCompanions: [],
      avatar: { ...DEFAULT_AVATAR },
      companionLooks: {},
    };
    setUser(emptyUser);
    window.location.reload();
  };

  // Open the community profile. Admin rights follow the signed-in Loob account
  // (admins[] / connected role), so there is no separate admin login step.
  const handleLoobricateClick = (loobricate: Loobricate) => {
    setSelectedLoobricate(loobricate);
    setShowLoobricateModal(true);
    if (setActiveLoobricate) {
      setActiveLoobricate(loobricate);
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

  // Memoize filtered and sorted entries with pagination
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

  // Get paginated entries
  const displayedEntries = useMemo(() => {
    return filteredAndSortedEntries.slice(0, displayCount);
  }, [filteredAndSortedEntries, displayCount]);

  // Handle load more
  const handleLoadMore = () => {
    setDisplayCount(prev => prev + ITEMS_PER_PAGE);
  };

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
        location: updatedEntry.location
      };
      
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
      
      const updatedData = await response.json();
      
      setEntries(prevEntries => 
        prevEntries.map(entry => 
          entry.id === updatedEntry.id ? {
            ...entry,
            ...updatedData,
            photos: Array.isArray(updatedData.photos) 
              ? updatedData.photos 
              : updatedData.photos?.gallery || entry.photos || []
          } : entry
        )
      );
      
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
    if (!hasLoadedInitialData) return '...';
    if (user.isAnonymous) return new Date().toLocaleDateString();

    // The account's own creation date is the one honest answer.
    if (user.createdAt) {
      const accountCreated = new Date(user.createdAt);
      if (!Number.isNaN(accountCreated.getTime())) return accountCreated.toLocaleDateString();
    }

    if (entries && entries.length > 0) {
      const oldestEntry = [...entries].sort((a, b) => 
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      )[0];
      return new Date(oldestEntry.createdAt).toLocaleDateString();
    }
    
    return new Date().toLocaleDateString();
  };

  // Add function to handle companion selection
  const handleCompanionSelect = async (companion: Companion) => {
    try {
      console.log('Profile: Setting active companion:', companion.name);
      await globalState.setActiveCompanion(companion);
      console.log('Profile: Successfully set active companion:', companion.name);
      return Promise.resolve();
    } catch (error) {
      console.error('Profile: Error setting active companion:', error);
      return Promise.reject(error);
    }
  };

  // Detect iOS for special handling (the shell's height is owned by useAppHeight).
  useEffect(() => {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    if (isIOS) {
      document.body.classList.add('ios-device');
    }
    return () => {
      if (isIOS) {
        document.body.classList.remove('ios-device');
      }
    };
  }, []);

  if (isLoading) {
    return <LoadingState type="full" message="Loading profile..." isLoading={true} />;
  }

  return (
    <div className="profile-container scroll-enabled">
      {/* User Profile Header - Simplified header for better mobile display */}
      <section className="profile-header">
        <div className="profile-header-content">
          <div className="profile-identity">
            <div className="profile-identity-avatar">
              <span className="profile-avatar-glow" aria-hidden="true" />
              <AvatarFigure
                avatar={userAvatar}
                size={86}
                className="profile-avatar-figure"
                label="Your avatar"
              />
              {walkingCompanion && (
                <CompanionSprite
                  src={walkingCompanion.icon}
                  name={walkingCompanion.name}
                  companionId={walkingCompanion.id}
                  looks={user.companionLooks}
                  size={42}
                  className="profile-identity-companion"
                />
              )}
            </div>
            <div className="profile-identity-copy">
              {user.isAnonymous && <span className="profile-eyebrow">Guest explorer</span>}
              <h1 className="profile-pseudonym">{user.pseudonym || 'Anonymous'}</h1>
              <p className="profile-subtitle">
                {user.isAnonymous
                  ? 'Your circle stays on this device until you sign in.'
                  : `Loobricating since ${getUserJoinDate()}`}
              </p>
              <ProfileNameEditor />
              <TrustStanding
                personName="Your trust"
                trust={trust}
                companion={
                  walkingCompanion
                    ? { id: walkingCompanion.id, name: walkingCompanion.name, icon: walkingCompanion.icon }
                    : null
                }
                looks={user.companionLooks}
                compact
                pending={trustPending}
              />
              <div className="profile-identity-actions">
                <button
                  type="button"
                  className="profile-avatar-edit"
                  onClick={() => setShowAvatarCustomizer(true)}
                >
                  <ProfileIcon name="avatar" /> Customize avatar
                </button>
                {walkingCompanion ? (
                  <button
                    type="button"
                    className="profile-avatar-edit"
                    onClick={() => setShowCompanionCustomizer(true)}
                  >
                    Dress {walkingCompanion.name}
                  </button>
                ) : null}
                {user.isAnonymous && (
                  <Link href="/?signin=1" className="profile-guest-signin">
                    Sign in to keep your circle
                  </Link>
                )}
              </div>
            </div>
          </div>
          {errorMessage && (
            <div className="network-error-message text-xs text-center my-1 px-2 py-1 bg-red-900/30 rounded-md mx-auto max-w-xs">
              <span className="text-red-300">{errorMessage}</span>
            </div>
          )}
        </div>
      </section>

      {/* Mobile-first content container with improved overflow handling */}
      <div className="profile-content-container">
        <section className="profile-section profile-circle-section mb-3">
          <h2 className="section-title flex items-center gap-2 text-lg md:text-xl mb-3">
            <ProfileIcon name="compass" /> Your circle
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="profile-panel">
              <div className="profile-panel-label">Walking with you</div>
              {walkingCompanion ? (
                <div className="flex items-center gap-3">
                  <CompanionSprite
                    src={walkingCompanion.icon}
                    name={walkingCompanion.name}
                    companionId={walkingCompanion.id}
                    looks={user.companionLooks}
                    size={44}
                  />
                  <div>
                    <div className="font-medium text-gray-100">{walkingCompanion.name}</div>
                    <div className="text-xs text-gray-400">{walkingCompanion.role}</div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-gray-300">
                  No companion yet. Choose one in Chat.
                </div>
              )}
            </div>
            <div className="profile-panel">
              <div className="profile-panel-label">
                In your circle · {circleCompanions.length} of {CREATURES.length}
              </div>
              {circleCompanions.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {circleCompanions.map((companion) => (
                    <span key={companion.id} className="profile-chip">
                      <CompanionSprite
                        src={companion.icon}
                        name={companion.name}
                        companionId={companion.id}
                        looks={user.companionLooks}
                        size={24}
                      />
                      {companion.name}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-gray-300">
                  The others are still wild. Meet them on the Map.
                </div>
              )}
            </div>
          </div>
        </section>

        <button
          type="button"
          className="profile-host-event"
          onClick={() => setShowHostEventModal(true)}
          aria-label="Host an event"
        >
          <span className="profile-host-event-art" aria-hidden="true">
            <img src="/motifs/main-hall.png" alt="" width={33} height={33} />
            <img src="/motifs/catering.png" alt="" width={33} height={33} />
            <img src="/motifs/speaker-stack.png" alt="" width={33} height={33} />
            <img src="/motifs/party-lights.png" alt="" width={33} height={33} />
          </span>
          <span className="profile-host-event-copy">
            <span className="profile-host-event-eyebrow">
              {lastHostEvent ? 'Host an event · Sourcing' : 'Host an event'}
            </span>
            <span className="profile-host-event-title">
              {lastHostEvent ? lastHostEvent.name : 'Plan something?'}
              {!lastHostEvent && <span className="profile-host-event-badge">New</span>}
            </span>
            <span className="profile-host-event-sub">
              {lastHostEvent
                ? `${lastHostEvent.needIds.length + lastHostEvent.customNeeds.length} needs in motion. ${
                    walkingCompanion?.name || 'Your companion'
                  } will email you when there's a decision to green-light.`
                : `Pick what you need. ${walkingCompanion?.name || 'Your companion'} sources it, negotiates with other agents, and asks for your green light.`}
            </span>
          </span>
          <span className="profile-host-event-chevron" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </span>
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 profile-hub-grid">
          {/* Column 1: Brief & Companions */}
          <div className="space-y-3 md:col-span-5 order-1">
            {/* Brief & Companions Section */}
            <section className="profile-section memory-companions-section">
              <h2 className="section-title flex items-center gap-2 text-lg md:text-xl mb-3">
                <ProfileIcon name="spark" /> Brief your companions
              </h2>
              
              <div className="mb-4">
                <div className="profile-rituals-intro">
                  <p>No feed to keep up with. Drop a plan or a change and your companions use it when you ask.</p>
                </div>

                <div className="profile-rituals">
                  <button
                    type="button"
                    className="profile-ritual profile-ritual--unload"
                    onClick={() => setShowDailyDumpModal(true)}
                    disabled={isLoading}
                  >
                    <span className="profile-ritual-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 4a6 6 0 0 0-3.7 10.7c.5.4.7.9.7 1.5V17h6v-.8c0-.6.2-1.1.7-1.5A6 6 0 0 0 12 4Z" />
                        <path d="M9.6 20h4.8M10.4 22h3.2" />
                      </svg>
                    </span>
                    <span className="profile-ritual-copy">
                      <span className="profile-ritual-title">Update companions</span>
                      <span className="profile-ritual-sub">A plan, a change, or an ask.</span>
                    </span>
                    <span className="profile-ritual-chevron" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`profile-ritual profile-ritual--quest ${hasDumpedToday ? 'is-ready' : 'is-locked'}`}
                    onClick={() => setShowDailyQuestModal(true)}
                    disabled={isLoading}
                  >
                    <span className="profile-ritual-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m5 12 5 5L20 7" />
                      </svg>
                    </span>
                    <span className="profile-ritual-copy">
                      <span className="profile-ritual-title-row">
                        <span className="profile-ritual-title">Today&apos;s move</span>
                        <span className="profile-ritual-badge">
                          {hasDumpedToday ? 'Ready' : 'Optional'}
                        </span>
                      </span>
                      <span className="profile-ritual-sub">
                        {hasDumpedToday ? 'One small next step, if you want it.' : 'Brief first to get one.'}
                      </span>
                    </span>
                    <span className="profile-ritual-chevron" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  className="profile-brief-link"
                  onClick={() => toggleView('MemoryBank')}
                >
                  <span className="profile-brief-link-label">See what your companions know</span>
                  <span className="profile-brief-link-meta">
                    {entries.length > 0 ? `${entries.length} saved` : 'Memory bank'}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </span>
                </button>
              </div>
              
              {/* Companions Section */}
              <div className="border-t border-gray-800 pt-3 mb-4">
                <h3 className="text-base font-medium text-gray-200 mb-2 flex items-center gap-2">
                  <ProfileIcon name="user" /> Companions
                </h3>
                
                <div className="profile-note mb-3">
                  <p className="text-gray-300 text-sm">Companions use your briefs and shared memories to help you find people, places, and things you need.</p>
                </div>
                
                <button 
                  onClick={() => setShowCompanionManager(true)}
                  className="companion-manager-button w-full text-center py-2 px-3 rounded-lg transition-colors"
                >
                  Manage Companions
                </button>
              </div>
              
{FEATURES.omiIntegration && (
              <div className="border-t border-gray-800 pt-3">
                <h3 className="text-base font-medium text-gray-200 mb-2 flex items-center gap-2">
                  <ProfileIcon name="mic" /> Omi Integration
                </h3>
                
                <div className="profile-note mb-3">
                  <p className="text-sm text-gray-300">
                    Sync your Memory Bank with Omi. Create memories there, send updates to your device, keep both in step.
                  </p>
                </div>
                
                <div className="space-y-2">
                  <button 
                    onClick={() => setShowOmiUpdateModal(true)}
                    className="omi-update-button w-full py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors"
                  >
                    <ProfileIcon name="refresh" /> Send Update or Create Memory
                  </button>
                  
                  <a 
                    href="https://docs.omi.me/docs/developer/apps/Introduction"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-center w-full py-2 px-3 rounded-lg text-sm font-medium bg-gray-700 hover:bg-gray-600 text-gray-200 transition-colors"
                  >
                    Learn About Omi
                  </a>
                </div>
              </div>
            )}
            </section>
          </div>
          
          {/* Column 2: Main Content - Camps and Discoveries */}
          <div className="space-y-3 md:col-span-7 order-2">
            {/* My Loobricates Section */}
            <section className="profile-section">
              <h2 className="section-title flex items-center gap-2 text-lg md:text-xl mb-3">
                <ProfileIcon name="users" /> My Loobricates
              </h2>
              <p className="profile-section-sub">
                Open a circle to browse its listings: spaces, gear and people you can ask.
              </p>
              
              {/* Camps list - Mobile-first grid */}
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
                      aria-label={`Open ${loobricate.name} listings and circle`}
                    >
                      <div className="loobricate-avatar mb-1">
                        {loobricate.profilePhoto ? (
                          <img 
                            src={loobricate.profilePhoto} 
                            alt={loobricate.name} 
                            loading="lazy"
                            className="w-12 h-12 sm:w-16 sm:h-16 object-cover rounded-full"
                          />
                        ) : (
                          <div className="loobricate-avatar-placeholder w-12 h-12 sm:w-16 sm:h-16">
                            {loobricate.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="loobricate-name text-center text-sm sm:text-base">
                        {loobricate.name}
                        {loobricate.admins && 
                         Array.isArray(loobricate.admins) && 
                         user.userId && 
                         loobricate.admins.some(adminId => adminId === user.userId) && (
                          <span className="admin-badge text-xs">Admin</span>
                        )}
                      </div>
                      <div className="text-xs text-gray-400 mt-1 text-center">
                        {loobricate.type === 'community' ? 'Community' : 'Venue'}
                      </div>
                      <div className="loobricate-card-link">
                        Open listings <span aria-hidden="true">→</span>
                      </div>
                    </div>
                  ))}
                  
                {/* Add new camp button */}
                <div 
                  className="loobricate-card add-card"
                  onClick={() => toggleView('AddEntry')}
                  role="button"
                  tabIndex={0}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      toggleView('AddEntry');
                    }
                  }}
                >
                  <div className="add-icon text-xl mb-1">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="12" y1="5" x2="12" y2="19"></line>
                      <line x1="5" y1="12" x2="19" y2="12"></line>
                    </svg>
                  </div>
                  <div className="font-medium text-sm sm:text-base">Add Loobricate</div>
                  <div className="text-xs text-gray-400 mt-1">Join or create</div>
                </div>
              </div>
            </section>
            
            {/* Recent Discoveries Section */}
            <section className="profile-section">
              <h2 className="section-title flex items-center gap-2 text-lg md:text-xl mb-3">
                <ProfileIcon name="star" /> Recent Discoveries
              </h2>
              
              {recentDiscoveries && recentDiscoveries.length > 0 ? (
                <div className="discoveries-grid">
                  {recentDiscoveries.map((discovery, index) => (
                    <div key={index} className="discovery-card">
                      <div className="discovery-title text-base font-medium">
                        {discovery.title || discovery.name || 'Unnamed Discovery'}
                      </div>
                      <div className="discovery-type text-xs text-gray-400 mb-1">
                        {discovery.type || 'Location'}
                      </div>
                      <div className="discovery-description text-sm text-gray-300 line-clamp-2">
                        {discovery.description || 'No description available'}
                      </div>
                      <div className="discovery-date text-xs text-gray-500 mt-1">
                        {new Date(discovery.discoveredAt || discovery.createdAt || Date.now()).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-discoveries text-center py-4">
                  <p className="text-gray-400 text-sm">Nothing discovered yet</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Places, people and events you find on the Map land here.
                  </p>
                  <button 
                    className="mt-3 px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-200 text-xs transition-colors"
                    onClick={() => toggleView('Map')}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="inline mr-1 h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                      <circle cx="12" cy="10" r="3"></circle>
                    </svg> 
                    Explore Map
                  </button>
                </div>
              )}
            </section>
                  </div>
                </div>
                
        {/* Offerings section remains commented out */}
      </div>

      {/* Modal container with fixed positioning */}
      <div className="modal-container fixed inset-0 z-50 pointer-events-none flex items-center justify-center overflow-hidden">
        {/* Modals */}
        {showDailyDumpModal && (
          <DailyDump
            onClose={() => setShowDailyDumpModal(false)}
            onDumpComplete={() => {
              setShowDailyDumpModal(false);
              setHasDumpedToday(true);
              refreshEntries(true);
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
          <div 
            className="pointer-events-auto fixed inset-0 bg-black/70 flex items-center justify-center p-4 overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isUpdating) {
                setIsEditModalOpen(false);
                setEditingEntry(null);
              }
            }}
          >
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

        {showLoobricateModal && selectedLoobricate && typeof document !== 'undefined' && createPortal(
          <div 
            className="loobricate-profile-modal-backdrop fixed inset-0 z-[10000] bg-black/70 flex items-start justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedLoobricate.name} profile`}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                handleModalClose();
              }
            }}
          >
            <LoobricateProfile
              loobricate={selectedLoobricate}
              onClose={handleModalClose}
              isAdmin={
                selectedLoobricate.role === 'admin' ||
                Boolean(user.userId && selectedLoobricate.admins?.includes(user.userId))
              }
              onUpdate={handleLoobricateUpdate}
            />
          </div>,
          document.body
        )}

        {FEATURES.omiIntegration && showOmiUpdateModal && (
          <div 
            className="pointer-events-auto fixed inset-0 bg-black/70 flex items-center justify-center p-4 overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setShowOmiUpdateModal(false);
              }
            }}
          >
            <SendOmiUpdate
              isOpen={showOmiUpdateModal}
              onClose={() => setShowOmiUpdateModal(false)}
            />
          </div>
        )}

        <HostEventModal
          open={showHostEventModal}
          onClose={() => setShowHostEventModal(false)}
          companionName={walkingCompanion?.name}
          ownerId={user.userId}
          displayName={user.pseudonym}
          companionId={user.activeCompanion || undefined}
          onLaunched={(event) => setLastHostEvent(event)}
        />

        {showCompanionManager && (
          <div 
            className="pointer-events-auto fixed inset-0 bg-black/70 flex items-center justify-center p-4 overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setShowCompanionManager(false);
              }
            }}
          >
            <CompanionManager
              isOpen={showCompanionManager}
              onClose={() => setShowCompanionManager(false)}
              onSelect={handleCompanionSelect}
            />
          </div>
        )}

        {showAvatarCustomizer && (
          <AvatarCustomizer
            isOpen={showAvatarCustomizer}
            avatar={userAvatar}
            companion={walkingCompanion ? { name: walkingCompanion.name, icon: walkingCompanion.icon } : null}
            onClose={() => setShowAvatarCustomizer(false)}
            onSave={async (next) => {
              await globalState.setAvatar(next);
              setShowAvatarCustomizer(false);
            }}
          />
        )}

        {showCompanionCustomizer && walkingCompanion && (
          <CompanionCustomizer
            isOpen={showCompanionCustomizer}
            companion={{ id: walkingCompanion.id, name: walkingCompanion.name, icon: walkingCompanion.icon }}
            looks={user.companionLooks || {}}
            onClose={() => setShowCompanionCustomizer(false)}
            onSave={async (companionId, look) => {
              await globalState.setCompanionLook(companionId, look);
            }}
          />
        )}
      </div>
    </div>
  );
};

