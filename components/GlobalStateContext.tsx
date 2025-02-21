"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { Companion } from './CompanionManager';

export type Loobricate = {
  id: string;
  name: string;
  description?: string;
  address?: string;
  adminUsername?: string;
  tags?: string[];
  type?: string;
  members?: string[];
  admins?: string[];
  email?: string;
  location?: { lat: number; lng: number };
  role?: 'admin' | 'member';
  profilePhoto?: string;
  profilePhotoPath?: string;
  coverPhoto?: string;
  coverPhotoPath?: string;
  photoUrls?: string[];
};

interface UserState {
  userId: string | null;
  pseudonym: string | null;
  email: string | null;
  phone: string | null;
  isAnonymous: boolean;
  connectedLoobricates: Loobricate[];
  activeLoobricate: Loobricate | null;
  activeCompanion: Companion | null;
  hasChosenCompanion: boolean;
  discoveredCompanions: string[];
}

export interface GlobalState extends UserState {
  sessionId: string | null;
  setSessionId: (id: string | null) => void;
  setUserState: (state: Partial<UserState>) => void;
  clearUserState: () => void;
  setActiveLoobricate: (loobricate: Loobricate | null) => void;
  setConnectedLoobricates: (loobricates: Loobricate[]) => void;
  setActiveCompanion: (companion: Companion | null) => void;
}

export const GlobalStateContext = createContext<GlobalState | undefined>(undefined);

const ANONYMOUS_PREFIX = 'anon-';

const fetchConnectedLoobricates = async (userId: string) => {
  try {
    const response = await fetch(`/api/users/${userId}/data`);
    const data = await response.json();
    
    if (response.ok && data.connectedLoobricates) {
      return data.connectedLoobricates;
    }
    return [];
  } catch (error) {
    console.error('Error fetching connected loobricates:', error);
    return [];
  }
};

export const GlobalStateProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [sessionId, setSessionIdState] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [userState, setUserStateData] = useState<UserState>({
    userId: null,
    pseudonym: null,
    email: null,
    phone: null,
    isAnonymous: true,
    connectedLoobricates: [],
    activeLoobricate: null,
    activeCompanion: null,
    hasChosenCompanion: false,
    discoveredCompanions: []
  });

  // Single effect to handle initialization and user data fetching
  useEffect(() => {
    const initializeState = async () => {
      console.log('Initializing GlobalStateContext...');
      setIsLoading(true);
      
      try {
        const storedState = localStorage.getItem('userState');
        const isLoggedIn = localStorage.getItem('isLoggedIn');
        
        console.log('Stored login state:', { isLoggedIn, hasStoredState: !!storedState });
        
        if (storedState && isLoggedIn === 'true') {
          const parsedState = JSON.parse(storedState);
          console.log('Found stored user state:', parsedState);
          
          if (parsedState.userId && !parsedState.userId.startsWith(ANONYMOUS_PREFIX)) {
            // First set the basic user state with validated companion data
            setUserStateData(prevState => ({
              ...prevState,
              ...parsedState,
              isAnonymous: false,
              activeCompanion: parsedState.activeCompanion || null,
              hasChosenCompanion: parsedState.hasChosenCompanion || false,
              discoveredCompanions: parsedState.discoveredCompanions || []
            }));
            
            // Then fetch fresh data
            try {
              const response = await fetch(`/api/users/${parsedState.userId}/data`);
              const data = await response.json();
              
              if (response.ok && data.user) {
                setUserStateData(prev => ({
                  ...prev,
                  ...parsedState,
                  connectedLoobricates: data.connectedLoobricates || [],
                  activeCompanion: data.user.activeCompanion || prev.activeCompanion,
                  hasChosenCompanion: data.user.hasChosenCompanion ?? prev.hasChosenCompanion,
                  discoveredCompanions: data.user.discoveredCompanions || prev.discoveredCompanions,
                  isAnonymous: false
                }));
              }
            } catch (error) {
              console.error('Error fetching user data:', error);
            }
          } else {
            console.log('Invalid stored user state, clearing...');
            localStorage.removeItem('userState');
            localStorage.removeItem('isLoggedIn');
            setUserStateData(prev => ({
              ...prev,
              userId: null,
              isAnonymous: true,
              activeCompanion: null,
              hasChosenCompanion: false,
              discoveredCompanions: []
            }));
          }
        } else {
          console.log('No stored user state found or user not logged in');
          setUserStateData(prev => ({
            ...prev,
            userId: null,
            isAnonymous: true
          }));
        }
      } catch (error) {
        console.error('Error initializing state:', error);
        localStorage.removeItem('userState');
        localStorage.removeItem('isLoggedIn');
        setUserStateData(prev => ({
          ...prev,
          userId: null,
          isAnonymous: true
        }));
      } finally {
        setIsLoading(false);
        setIsInitialized(true);
      }
    };

    initializeState();
  }, []); // Only run once on mount

  // Persist state changes to localStorage, but only after initialization
  useEffect(() => {
    if (!isInitialized || isLoading) return;

    if (userState.userId && !userState.userId.startsWith(ANONYMOUS_PREFIX)) {
      console.log('Persisting user state to localStorage:', userState);
      localStorage.setItem('userState', JSON.stringify(userState));
      localStorage.setItem('isLoggedIn', 'true');
    } else if (!userState.userId) {
      // Clear storage if no userId
      localStorage.removeItem('userState');
      localStorage.removeItem('isLoggedIn');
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

  const setUserState = (newState: Partial<UserState>) => {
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
      userId: null,
      pseudonym: null,
      email: null,
      phone: null,
      isAnonymous: true,
      connectedLoobricates: [],
      activeLoobricate: null,
      activeCompanion: null,
      hasChosenCompanion: false,
      discoveredCompanions: []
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

  return (
    <GlobalStateContext.Provider
      value={{
        ...userState,
        sessionId,
        setSessionId,
        setUserState,
        clearUserState,
        setActiveLoobricate,
        setConnectedLoobricates,
        setActiveCompanion,
      }}
    >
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
