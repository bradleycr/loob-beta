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
  // Add a ref to track the last processed state
  const lastProcessedStateRef = useRef<string>('');

  useEffect(() => {
    // Skip initialization if initialState is provided (for testing)
    if (initialState) {
      return;
    }

    const initializeState = async () => {
      console.log('Initializing GlobalStateContext...');
      setIsLoading(true);

      try {
        const storedState = localStorage.getItem('userState');
        const isLoggedIn = localStorage.getItem('isLoggedIn');
        let parsedState: Partial<User> | null = null;

        if (storedState && isLoggedIn === 'true') {
          try {
            parsedState = JSON.parse(storedState) as Partial<User>;
            console.log('GlobalStateContext: Found stored user state', {
              userId: parsedState?.userId,
              isAnonymous: parsedState?.isAnonymous
            });
          } catch (e) {
            console.error('Failed to parse stored state:', e);
            parsedState = null;
          }
          
          if (parsedState?.userId) {
            // First set the basic user state without triggering rerenders of effects
            // Use a functional update to avoid dependency on current state
            setUserStateData(prev => ({
              ...prev,
              ...parsedState as User,
              isAnonymous: parsedState?.isAnonymous ?? false
            }));

            // Then fetch fresh data
            try {
              const response = await fetch(`/api/users/${parsedState.userId}/data`);
              const data = await response.json();
              
              if (response.ok && data.user) {
                // Update user state with fresh data
                // Use functional update to avoid dependency on current state
                setUserStateData(prev => ({
                  ...prev,
                  pseudonym: data.user.pseudonym || prev.pseudonym,
                  email: data.user.email || prev.email,
                  phone: data.user.phone || prev.phone,
                  activeCompanion: data.user.activeCompanion || prev.activeCompanion,
                  activeLoobricate: data.user.activeLoobricate || prev.activeLoobricate,
                  hasChosenCompanion: data.user.hasChosenCompanion ?? prev.hasChosenCompanion,
                  discoveredCompanions: data.user.discoveredCompanions || prev.discoveredCompanions,
                  isAnonymous: parsedState?.isAnonymous ?? false
                }));

                // Fetch and set connected loobricates
                const loobricates = await fetchConnectedLoobricates(parsedState.userId);
                // Use functional update to avoid dependency on current state
                setUserStateData(prev => ({
                  ...prev,
                  connectedLoobricates: loobricates,
                  // If there's an active loobricate, update it with fresh data
                  activeLoobricate: prev.activeLoobricate 
                    ? loobricates.find(l => l.id === prev.activeLoobricate?.id) || null
                    : null
                }));
              }
            } catch (error) {
              console.error('Error fetching user data:', error);
              // On error, keep the stored state but mark as initialized
              setIsInitialized(true);
            }
          } else {
            console.log('Invalid stored user state, clearing...');
            localStorage.removeItem('userState');
            localStorage.removeItem('isLoggedIn');
            // Use functional update to avoid dependency on current state
            setUserStateData(prev => ({
              ...prev,
              userId: '',
              isAnonymous: true,
              activeCompanion: null,
              activeLoobricate: null,
              hasChosenCompanion: false,
              discoveredCompanions: [],
              editingEntry: null,
              isRecording: false,
              isProcessing: false,
              transcription: null
            }));
          }
        } else {
          console.log('No stored user state found or user not logged in');
          // Use functional update to avoid dependency on current state
          setUserStateData(prev => ({
            ...prev,
            userId: '',
            isAnonymous: true,
            activeCompanion: null,
            activeLoobricate: null,
            hasChosenCompanion: false,
            discoveredCompanions: [],
            editingEntry: null,
            isRecording: false,
            isProcessing: false,
            transcription: null
          }));
        }

        if (!parsedState?.userId || parsedState.userId.startsWith(ANONYMOUS_PREFIX)) {
          const loobricates = await fetchConnectedLoobricates(null);
          // Use functional update to avoid dependency on current state
          setUserStateData(prev => ({
            ...prev,
            connectedLoobricates: loobricates
          }));
        }
      } catch (error) {
        console.error('Error initializing state:', error);
      } finally {
        setIsInitialized(true);
        setIsLoading(false);
      }
    };

    initializeState();
  }, [initialState]); // Only depend on initialState, not the current state values

  // Persist state changes to localStorage, but only after initialization
  useEffect(() => {
    if (!isInitialized || isLoading) return;

    if (userState.userId && !userState.userId.startsWith(ANONYMOUS_PREFIX)) {
      // Check if the state we're about to save is different from what's already in localStorage
      const existingState = localStorage.getItem('userState');
      const newStateJSON = JSON.stringify(userState);
      
      // Check if we've already processed this exact state
      if (lastProcessedStateRef.current === newStateJSON) {
        return; // Skip if we've already processed this exact state
      }
      
      // Only save if the state has actually changed
      if (existingState !== newStateJSON) {
        console.log('Persisting user state to localStorage:', userState);
        localStorage.setItem('userState', newStateJSON);
        localStorage.setItem('isLoggedIn', 'true');
        // Update the ref to track this state as processed
        lastProcessedStateRef.current = newStateJSON;
      }
    } else if (!userState.userId) {
      // Clear storage if no userId
      localStorage.removeItem('userState');
      localStorage.removeItem('isLoggedIn');
      // Reset the processed state ref
      lastProcessedStateRef.current = '';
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
    console.log('Setting new user state:', newState);
    setUserStateData(prev => {
      const updated = { ...prev, ...newState };
      // Ensure isAnonymous is correctly set based on userId
      updated.isAnonymous = !updated.userId || updated.userId.startsWith(ANONYMOUS_PREFIX);
      return updated;
    });
  };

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

  const setActiveCompanion = (companion: Companion | null) => {
    setUserStateData(prev => ({
      ...prev,
      activeCompanion: companion
    }));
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
