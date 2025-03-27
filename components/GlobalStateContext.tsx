"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode, useRef } from "react";
import type { ViewType } from './HomePage';

export interface Companion {
  id: string;
  name: string;
  type?: string;
  description?: string;
  systemPrompt?: string;
  icon?: string;
  isBaseCompanion?: boolean;
  contextPath?: string;
}

export type Loobricate = {
  id: string;
  name: string;
  description: string;
  address: string;
  adminUsername: string;
  tags: string[];
  type: 'community' | 'venue' | 'gear' | 'talent';
  members: string[];
  admins: string[];
  email?: string;
  location?: { lat: number; lng: number };
  role?: 'admin' | 'member';
  profilePhoto?: string;
  profilePhotoPath?: string;
  coverPhoto?: string;
  coverPhotoPath?: string;
  photoUrls?: string[];
  isLoobricate?: boolean;
  dataType: 'loobricate' | 'userEntry';
  offeringType?: string;
};

export interface Entry {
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

export interface User {
  userId: string;
  pseudonym: string;
  email: string;
  phone: string;
  isAnonymous: boolean;
  connectedLoobricates: Loobricate[];
  activeCompanion: Companion | null;
  activeLoobricate: Loobricate | null;
  hasChosenCompanion: boolean;
  discoveredCompanions: Companion[];
}

export interface GlobalState extends User {
  sessionId: string | null;
  isRecording: boolean;
  setSessionId: (id: string | null) => void;
  setUserState: (state: Partial<User>) => void;
  clearUserState: () => void;
  setActiveLoobricate: (loobricate: Loobricate | null) => void;
  setConnectedLoobricates: (loobricates: Loobricate[]) => void;
  setActiveCompanion: (companion: Companion | null) => void;
  view: ViewType;
  setView: (view: ViewType) => void;
  setEditingEntry: (entry: Entry | null) => void;
  setIsRecording: (isRecording: boolean) => void;
  setIsProcessing: (isProcessing: boolean) => void;
  setTranscription: (transcription: string | null) => void;
  user: User;
  setUser: (user: User) => void;
}

export const GlobalStateContext = createContext<GlobalState | undefined>(undefined);

const ANONYMOUS_PREFIX = 'anon-';

const fetchConnectedLoobricates = async (userId: string | null): Promise<Loobricate[]> => {
  try {
    if (!userId) {
      // For anonymous users, fetch public loobricates
      console.log('Fetching public loobricates for anonymous user');
      try {
        const response = await fetch('/api/loobricates');
        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          console.error(`Failed to fetch loobricates: ${response.status} ${response.statusText}, ${errorText}`);
          return []; // Return empty array rather than throwing
        }
        const data = await response.json();
        
        if (!Array.isArray(data)) {
          console.error('Expected array of loobricates but got:', typeof data);
          return [];
        }

        return data
          .filter((l: any) => l.dataType === 'loobricate')
          .map((l: any) => ({
            id: l.id,
            name: l.name || 'Unnamed Loobricate',
            description: l.description || '',
            address: l.addressLine1 ? `${l.addressLine1}, ${l.city || 'Berlin'}` : '',
            adminUsername: l.adminUsername || '',
            tags: l.tags || [],
            type: l.type || 'community',
            members: l.members || [],
            admins: l.admins || [],
            email: l.email,
            location: l.location,
            dataType: 'loobricate',
            profilePhoto: l.profilePhoto,
            profilePhotoPath: l.profilePhotoPath,
            coverPhoto: l.coverPhoto,
            coverPhotoPath: l.coverPhotoPath,
            isLoobricate: true
          }));
      } catch (error) {
        console.error('Error fetching public loobricates:', error);
        return []; // Return empty array on error
      }
    }

    // Logged-in users get connected loobricates
    console.log(`Fetching user data for userId: ${userId}`);
    
    // Add retries for API calls
    let retries = 0;
    const maxRetries = 3;
    
    while (retries < maxRetries) {
      try {
        const response = await fetch(`/api/users/${userId}/data`);
        
        // Check for various error conditions and provide helpful messages
        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          console.error(`User data API response error (${response.status}): ${errorText || response.statusText}`);
          
          if (response.status === 404) {
            console.warn(`User not found. User ID ${userId} may not exist in the database`);
            return []; // Return empty array for non-existent user
          } else if (response.status === 401 || response.status === 403) {
            console.warn('Authentication error. User may need to sign in again');
            throw new Error('Authentication error. Please sign in again');
          } else {
            if (retries < maxRetries - 1) {
              retries++;
              console.log(`Retrying fetch (attempt ${retries} of ${maxRetries - 1})...`);
              // Exponential backoff
              await new Promise(resolve => setTimeout(resolve, retries * 1000));
              continue; // Try again
            } else {
              throw new Error(`Failed to fetch user data: ${response.statusText || response.status}`);
            }
          }
        }
        
        const data = await response.json();
        
        if (!data.connectedLoobricates || !Array.isArray(data.connectedLoobricates)) {
          console.warn('Expected array of connected loobricates but got:', typeof data.connectedLoobricates);
          return [];
        }
        
        return data.connectedLoobricates
          .filter((l: any) => l.dataType === 'loobricate')
          .map((l: any) => ({
            id: l.id,
            name: l.name || 'Unnamed Loobricate',
            description: l.description || '',
            address: l.addressLine1 ? `${l.addressLine1}, ${l.city || 'Berlin'}` : '',
            adminUsername: l.adminUsername || '',
            tags: l.tags || [],
            type: l.type || 'community',
            members: l.members || [],
            admins: l.admins || [],
            email: l.email,
            location: l.location,
            dataType: 'loobricate',
            profilePhoto: l.profilePhoto,
            profilePhotoPath: l.profilePhotoPath,
            coverPhoto: l.coverPhoto,
            coverPhotoPath: l.coverPhotoPath,
            isLoobricate: true,
            role: l.admins?.includes(userId) ? 'admin' : 'member'
          }));
      } catch (apiError) {
        if (retries < maxRetries - 1) {
          retries++;
          console.log(`Retrying after error (attempt ${retries} of ${maxRetries - 1})...`);
          // Exponential backoff
          await new Promise(resolve => setTimeout(resolve, retries * 1000));
          continue; // Try again
        }
        console.error('Error fetching user data from API:', apiError);
        throw apiError; // Re-throw on final attempt
      }
    }
    
    // Should never reach here due to return or throw in the loop
    return [];
  } catch (error) {
    console.error('Error in fetchConnectedLoobricates:', error);
    
    // Provide a fallback to handle errors gracefully
    console.log('Returning empty loobricates array due to error');
    return [];
  }
};

export const GlobalStateProvider: React.FC<{ 
  children: ReactNode;
  initialState?: Partial<GlobalState>;
}> = ({ children, initialState }) => {
  const [sessionId, setSessionIdState] = useState<string | null>(initialState?.sessionId ?? null);
  const [isInitialized, setIsInitialized] = useState(!!initialState);
  const [isLoading, setIsLoading] = useState(!initialState);
  const [isRecording, setIsRecordingState] = useState(initialState?.isRecording ?? false);
  const [userState, setUserStateData] = useState<User>({
    userId: initialState?.userId ?? '',
    pseudonym: initialState?.pseudonym ?? '',
    email: initialState?.email ?? '',
    phone: initialState?.phone ?? '',
    isAnonymous: initialState?.isAnonymous ?? true,
    connectedLoobricates: initialState?.connectedLoobricates ?? [],
    activeCompanion: initialState?.activeCompanion ?? null,
    activeLoobricate: initialState?.activeLoobricate ?? null,
    hasChosenCompanion: initialState?.hasChosenCompanion ?? false,
    discoveredCompanions: initialState?.discoveredCompanions ?? [],
  });
  const [currentView, setCurrentView] = useState<ViewType>(initialState?.view ?? 'Profile');
  const lastProcessedStateRef = useRef<string>('');
  const isDev = process.env.NODE_ENV === 'development';

  // Add development-specific debug logging
  useEffect(() => {
    if (isDev) {
      console.log('[GlobalStateContext] Development mode detected');
      console.log('[GlobalStateContext] Current state:', {
        isInitialized,
        isLoading,
        userState: {
          userId: userState.userId,
          isAnonymous: userState.isAnonymous,
          hasActiveCompanion: !!userState.activeCompanion
        }
      });
    }
  }, [isDev, isInitialized, isLoading, userState]);

  // Modify the state sync effect to handle development environment
  useEffect(() => {
    const syncState = async () => {
      if (typeof window === 'undefined') return;

      try {
        const storedState = localStorage.getItem('userState');
        const isLoggedIn = localStorage.getItem('isLoggedIn');
        
        if (storedState && isLoggedIn === 'true') {
          const parsedState = JSON.parse(storedState);
          
          // In development, always log the state comparison
          if (isDev) {
            console.log('[GlobalStateContext] State sync comparison:', {
              stored: {
                userId: parsedState?.userId,
                isAnonymous: parsedState?.isAnonymous,
                hasActiveCompanion: !!parsedState?.activeCompanion
              },
              current: {
                userId: userState.userId,
                isAnonymous: userState.isAnonymous,
                hasActiveCompanion: !!userState.activeCompanion
              }
            });
          }
          
          // Only update if the state is different
          const currentStateString = JSON.stringify(userState);
          if (currentStateString !== storedState) {
            if (isDev) {
              console.log('[GlobalStateContext] Updating state from localStorage');
            }
            
            // Simplified logic: user is anonymous only if not logged in
            const isAnonymous = !isLoggedIn;
            
            setUserStateData(prev => ({
              ...prev,
              ...parsedState,
              isAnonymous,
              // Ensure all required fields are present
              connectedLoobricates: parsedState.connectedLoobricates || prev.connectedLoobricates || [],
              discoveredCompanions: parsedState.discoveredCompanions || prev.discoveredCompanions || [],
              activeCompanion: parsedState.activeCompanion || null,
              hasChosenCompanion: parsedState.hasChosenCompanion ?? prev.hasChosenCompanion ?? false
            }));
          }
        }
      } catch (error) {
        console.error('[GlobalStateContext] Error syncing state:', error);
      }
    };

    // Initial sync
    syncState();

    // In development, use a shorter sync interval
    const syncInterval = setInterval(syncState, isDev ? 2000 : 5000);

    return () => {
      if (isDev) {
        console.log('[GlobalStateContext] Cleaning up sync interval');
      }
      clearInterval(syncInterval);
    };
  }, [isDev]);

  // Modify the initialization effect
  useEffect(() => {
    if (initialState) {
      if (isDev) {
        console.log('[GlobalStateContext] Using provided initialState');
      }
      setIsInitialized(true);
      setIsLoading(false);
      return;
    }

    const initializeState = async () => {
      if (isDev) {
        console.log('[GlobalStateContext] Starting initialization');
      }
      setIsLoading(true);

      try {
        const storedState = localStorage.getItem('userState');
        const isLoggedIn = localStorage.getItem('isLoggedIn');
        let parsedState: Partial<User> | null = null;

        if (storedState && isLoggedIn === 'true') {
          try {
            parsedState = JSON.parse(storedState) as Partial<User>;
            if (isDev) {
              console.log('[GlobalStateContext] Found stored state:', {
              userId: parsedState?.userId,
                isAnonymous: parsedState?.isAnonymous,
                hasActiveCompanion: !!parsedState?.activeCompanion
            });
            }
          } catch (e) {
            console.error('[GlobalStateContext] Failed to parse stored state:', e);
            parsedState = null;
          }
          
          if (parsedState?.userId) {
            try {
              // Simplified logic: user is anonymous only if not logged in
              const isAnonymous = !isLoggedIn;
              
              // Update state with proper error handling
              setUserStateData(prev => {
                const newState = {
                  ...prev,
                  ...parsedState as User,
                  isAnonymous
                };
                if (isDev) {
                  console.log('[GlobalStateContext] Setting initial state:', {
                    userId: newState.userId,
                    hasActiveCompanion: !!newState.activeCompanion,
                    isLoggedIn
                  });
                }
                return newState;
              });

              // Fetch fresh data if we have a userId
              const response = await fetch(`/api/users/${parsedState.userId}/data`);
              if (response.ok) {
                const data = await response.json();
                if (data.user) {
                  if (isDev) {
                    console.log('[GlobalStateContext] Updating with fresh data:', {
                      userId: data.user.userId,
                      hasActiveCompanion: !!data.user.activeCompanion
                    });
                  setUserStateData(prev => ({
                    ...prev,
                      ...data.user,
                      isAnonymous: !isLoggedIn
                    }));
                  }
                }
              }
            } catch (error) {
              console.error('[GlobalStateContext] Error updating user state:', error);
            }
          }
        }
      } catch (error) {
        console.error('[GlobalStateContext] Error initializing state:', error);
      } finally {
        if (isDev) {
          console.log('[GlobalStateContext] Initialization complete');
        }
        setIsInitialized(true);
        setIsLoading(false);
      }
    };

    initializeState();
  }, [initialState, isDev]);

  // Modify the state persistence effect
  useEffect(() => {
    if (!isInitialized || isLoading) return;

    if (userState.userId && !userState.userId.startsWith(ANONYMOUS_PREFIX)) {
      const newStateJSON = JSON.stringify(userState);
      
      // Only save if the state has actually changed
      if (lastProcessedStateRef.current !== newStateJSON) {
        console.log('Persisting user state to localStorage:', {
          userId: userState.userId,
          isAnonymous: userState.isAnonymous,
          hasActiveCompanion: !!userState.activeCompanion
        });
        
        try {
        localStorage.setItem('userState', newStateJSON);
        localStorage.setItem('isLoggedIn', 'true');
        lastProcessedStateRef.current = newStateJSON;
        } catch (error) {
          console.error('Error persisting state:', error);
        }
      }
    } else if (!userState.userId) {
      try {
      localStorage.removeItem('userState');
      localStorage.removeItem('isLoggedIn');
      lastProcessedStateRef.current = '';
      } catch (error) {
        console.error('Error clearing state:', error);
      }
    }
  }, [userState, isInitialized, isLoading]);

  const setSessionId = (id: string | null) => {
    setSessionIdState(id);
    if (id) {
      localStorage.setItem('sessionId', id);
    } else {
      localStorage.removeItem('sessionId');
    }
  };

  const setUserState = (newState: Partial<User>) => {
    if (isDev) {
      console.log('[GlobalStateContext] Setting new user state:', {
        userId: newState.userId,
        isAnonymous: newState.isAnonymous,
        hasActiveCompanion: !!newState.activeCompanion
      });
    }
    
    setUserStateData(prev => {
      // First create updated state with all fields
      const updated = { 
        ...prev, 
        ...newState,
        // Ensure all required fields are present
        connectedLoobricates: newState.connectedLoobricates || prev.connectedLoobricates || [],
        discoveredCompanions: newState.discoveredCompanions || prev.discoveredCompanions || [],
        activeCompanion: newState.activeCompanion || prev.activeCompanion || null,
        hasChosenCompanion: newState.hasChosenCompanion ?? prev.hasChosenCompanion ?? false
      };
      
      // CRITICAL SECTION: Handle isAnonymous flag properly
      // If isAnonymous is explicitly provided in newState, respect it unconditionally
      if (newState.isAnonymous !== undefined) {
        updated.isAnonymous = newState.isAnonymous;
        console.log('[GlobalStateContext] Using explicit isAnonymous:', updated.isAnonymous);
      }
      // If userId is provided in newState and is not empty, user is NOT anonymous
      else if (newState.userId && newState.userId.length > 0) {
        updated.isAnonymous = false;
        console.log('[GlobalStateContext] Setting isAnonymous=false due to userId presence');
      }
      
      if (isDev) {
        console.log('[GlobalStateContext] Updated state:', {
          userId: updated.userId,
          isAnonymous: updated.isAnonymous,
          hasActiveCompanion: !!updated.activeCompanion,
          isLoggedIn: localStorage.getItem('isLoggedIn') === 'true'
        });
      }
      
      return updated;
    });
  };

  // Add a new effect to handle anonymous state changes
  useEffect(() => {
    if (isDev) {
      console.log('[GlobalStateContext] Anonymous state changed:', {
        userId: userState.userId,
        isAnonymous: userState.isAnonymous,
        hasActiveCompanion: !!userState.activeCompanion
      });
    }
    
    // If user becomes anonymous, clear sensitive data
    if (userState.isAnonymous) {
      setUserStateData(prev => ({
        ...prev,
        activeCompanion: null,
        hasChosenCompanion: false,
        discoveredCompanions: [],
        connectedLoobricates: []
      }));
    }
  }, [userState.isAnonymous, isDev]);

  // Modify the state sync effect to handle anonymous state
  useEffect(() => {
    const syncState = async () => {
      if (typeof window === 'undefined') return;

      try {
        const storedState = localStorage.getItem('userState');
        const isLoggedIn = localStorage.getItem('isLoggedIn');
        
        if (storedState && isLoggedIn === 'true') {
          const parsedState = JSON.parse(storedState);
          
          // In development, always log the state comparison
          if (isDev) {
            console.log('[GlobalStateContext] State sync comparison:', {
              stored: {
                userId: parsedState?.userId,
                isAnonymous: parsedState?.isAnonymous,
                hasActiveCompanion: !!parsedState?.activeCompanion
              },
              current: {
                userId: userState.userId,
                isAnonymous: userState.isAnonymous,
                hasActiveCompanion: !!userState.activeCompanion
              }
            });
          }
          
          // Only update if the state is different - use deep comparison instead of JSON stringify
          const isDifferent = parsedState.userId !== userState.userId ||
                              parsedState.isAnonymous !== userState.isAnonymous ||
                              !!parsedState.activeCompanion !== !!userState.activeCompanion;
                              
          if (isDifferent) {
            if (isDev) {
              console.log('[GlobalStateContext] Updating state from localStorage');
            }
            
            // Simplified logic: user is anonymous only if not logged in
            const isAnonymous = !isLoggedIn;
            
            setUserStateData(prev => ({
              ...prev,
              ...parsedState,
              isAnonymous,
              // Ensure all required fields are present
              connectedLoobricates: parsedState.connectedLoobricates || prev.connectedLoobricates || [],
              discoveredCompanions: parsedState.discoveredCompanions || prev.discoveredCompanions || [],
              activeCompanion: parsedState.activeCompanion || null,
              hasChosenCompanion: parsedState.hasChosenCompanion ?? prev.hasChosenCompanion ?? false
            }));
          }
        }
      } catch (error) {
        console.error('[GlobalStateContext] Error syncing state:', error);
      }
    };

    // Initial sync
    syncState();

    // In development, use a shorter sync interval
    const syncInterval = setInterval(syncState, isDev ? 2000 : 5000);

    return () => {
      if (isDev) {
        console.log('[GlobalStateContext] Cleaning up sync interval');
      }
      clearInterval(syncInterval);
    };
  }, [isDev]); // Remove userState from dependencies to prevent infinite loop

  // Add a special effect to sync with authState when user logs in
  useEffect(() => {
    // Use refs to track previous state for comparison
    const prevStateRef = useRef<string | null>(null);
    
    const syncAuthState = () => {
      try {
        const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
        const storedState = localStorage.getItem('userState');
        
        // Skip if nothing has changed since last sync
        if (storedState === prevStateRef.current) {
          return;
        }
        
        // Update the previous state ref
        prevStateRef.current = storedState;
        
        if (storedState && isLoggedIn) {
          try {
            const parsedState = JSON.parse(storedState);
            
            if (parsedState && parsedState.userId) {
              console.log('[GlobalStateContext] Auth sync: Found logged in user in localStorage', {
                userId: parsedState.userId,
                isAnonymous: false // Explicitly set to false for logged in users
              });
              
              // Set user state with isAnonymous explicitly as false
              setUserStateData(prev => {
                // Only update if userId has changed or anonymous state is wrong
                if (prev.userId !== parsedState.userId || prev.isAnonymous !== false) {
                  return {
                    ...prev,
                    ...parsedState,
                    isAnonymous: false // Explicitly set to false for logged in users
                  };
                }
                return prev;
              });
            }
          } catch (e) {
            console.error('[GlobalStateContext] Auth sync: Error parsing stored state:', e);
          }
        }
      } catch (e) {
        console.error('[GlobalStateContext] Auth sync error:', e);
      }
    };
    
    // Initial sync
    syncAuthState();
    
    // Set up interval for periodic checks, but less frequent to prevent loops
    const syncInterval = setInterval(syncAuthState, 5000);
    
    // Listen for storage events to catch changes from other tabs
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'isLoggedIn' || e.key === 'userState') {
        console.log('[GlobalStateContext] Storage change detected:', e.key);
        // Add a small delay to prevent rapid consecutive updates
        setTimeout(syncAuthState, 100);
      }
    };
    
    window.addEventListener('storage', handleStorageChange);
    
    return () => {
      clearInterval(syncInterval);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const clearUserState = () => {
    console.log('Clearing user state...');
    localStorage.removeItem('userState');
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('sessionId');
    setUserStateData({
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
    });
    console.log('User state cleared');
  };

  const setActiveLoobricate = (loobricate: Loobricate | null) => {
    setUserStateData(prev => ({
      ...prev,
      activeLoobricate: loobricate
    }));
  };

  const setConnectedLoobricates = (loobricates: Loobricate[]) => {
    setUserStateData(prev => ({
      ...prev,
      connectedLoobricates: loobricates
    }));
  };

  const setActiveCompanion = async (companion: Companion | null) => {
    if (isDev) {
      console.log('[GlobalStateContext] Setting active companion:', {
        companionId: companion?.id,
        companionName: companion?.name,
        userId: userState.userId
      });
    }

    // Update local state immediately
    setUserStateData(prev => ({
      ...prev,
      activeCompanion: companion,
      hasChosenCompanion: !!companion
    }));

    // If we have a userId, persist to server
    if (userState.userId && !userState.userId.startsWith(ANONYMOUS_PREFIX)) {
      try {
        console.log(`[GlobalStateContext] Persisting companion to server for user ${userState.userId}`);
        
        // Create companion payload with required fields
        const companionPayload = {
          activeCompanion: companion,
          hasChosenCompanion: !!companion,
          discoveredCompanions: companion ? 
            [...new Set([...(userState.discoveredCompanions || []), companion.id])] : 
            userState.discoveredCompanions || []
        };
        
        // Make API request
        const response = await fetch(`/api/users/${userState.userId}/companions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(companionPayload)
        });

        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          console.error(
            `[GlobalStateContext] Failed to persist companion data to server. Status: ${response.status}`, 
            errorText ? `Error: ${errorText}` : 'No error details available'
          );
        } else {
          console.log('[GlobalStateContext] Successfully persisted companion to server');
        }
      } catch (error) {
        console.error('[GlobalStateContext] Error persisting companion data:', error);
      }
    } else {
      console.log('[GlobalStateContext] User is anonymous or missing userId, not persisting to server');
      
      // For anonymous users, store in anonymousUserState
      if (userState.isAnonymous) {
        try {
          localStorage.setItem('anonymousUserState', JSON.stringify({
            activeCompanion: companion,
            hasChosenCompanion: !!companion
          }));
        } catch (e) {
          console.error('[GlobalStateContext] Error saving anonymous companion state:', e);
        }
      }
    }

    // Update localStorage
    try {
      const storedState = localStorage.getItem('userState');
      if (storedState) {
        const parsedState = JSON.parse(storedState);
        const updatedState = {
          ...parsedState,
          activeCompanion: companion,
          hasChosenCompanion: !!companion,
          // Also update discovered companions if selecting a companion
          discoveredCompanions: companion ? 
            [...new Set([...(parsedState.discoveredCompanions || []), companion.id])] : 
            parsedState.discoveredCompanions || []
        };
        localStorage.setItem('userState', JSON.stringify(updatedState));
      }
    } catch (error) {
      console.error('[GlobalStateContext] Error updating localStorage:', error);
    }
  };

  const handleViewChange = (newView: ViewType) => {
    setCurrentView(newView);
  };

  const setEditingEntry = (entry: Entry | null) => {
    setUserStateData(prev => ({
      ...prev,
      editingEntry: entry
    }));
  };

  const setIsRecording = (isRecording: boolean) => {
    setIsRecordingState(isRecording);
  };

  const setIsProcessing = (isProcessing: boolean) => {
    setUserStateData(prev => ({
      ...prev,
      isProcessing: isProcessing
    }));
  };

  const setTranscription = (transcription: string | null) => {
    setUserStateData(prev => ({
      ...prev,
      transcription: transcription
    }));
  };

  const value = {
    ...userState,
    sessionId,
    isRecording,
    setIsRecording,
    setSessionId,
    setUserState,
    clearUserState,
    setActiveLoobricate,
    setConnectedLoobricates,
    setActiveCompanion,
    view: currentView,
    setView: handleViewChange,
    setEditingEntry,
    setIsProcessing,
    setTranscription,
    user: userState,
    setUser: setUserState
  };

  return (
    <GlobalStateContext.Provider value={value}>
      {!isLoading ? children : null}
    </GlobalStateContext.Provider>
  );
};

export const useGlobalState = (): GlobalState => {
  const context = useContext(GlobalStateContext);
  if (!context) {
    throw new Error("useGlobalState must be used within a GlobalStateProvider");
  }
  return context;
};
