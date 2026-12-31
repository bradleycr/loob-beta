"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode, useRef, useCallback } from "react";
import type { ViewType } from './HomePage';
import { getCompanionById, isStarterCompanion, normalizeCompanionIds } from '@/lib/companions';
import { AvatarConfig, DEFAULT_AVATAR, normalizeAvatar } from '@/lib/avatar';
import {
  type CompanionLook,
  type CompanionLookMap,
  normalizeCompanionLook,
  normalizeCompanionLooks,
} from '@/lib/companionLook';
import { FEATURES } from '@/lib/featureFlags';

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
  website?: string;
  unclaimed?: boolean;
  addedBy?: string;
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
  connectedLoobricates: (Loobricate | string)[];
  activeCompanion: string | null;
  activeLoobricate: Loobricate | null;
  hasChosenCompanion: boolean;
  discoveredCompanions: string[];
  /** Street-level explorer look shown on the 3D map (see lib/avatar). */
  avatar: AvatarConfig;
  /** Colour and hat for each companion, keyed by companion id. */
  companionLooks?: CompanionLookMap;
  omiUid?: string;
  /** Display fields used by profile components */
  photoURL?: string;
  displayName?: string;
  /** Voice capture state persisted with the user session */
  isProcessing?: boolean;
  transcription?: string | null;
  /** ISO timestamp of account creation, carried through the session payload. */
  createdAt?: string | null;
}

export interface GlobalState extends User {
  sessionId: string | null;
  isRecording: boolean;
  isProcessing: boolean;
  transcription: string | null;
  /** The full current user object (alias of the spread user state) */
  userState: User;
  setSessionId: (id: string | null) => void;
  setUserState: (
    state: Partial<User> | null | ((prev: User) => Partial<User>)
  ) => void;
  clearUserState: () => void;
  setActiveLoobricate: (loobricate: Loobricate | null) => void;
  setConnectedLoobricates: (loobricates: Loobricate[]) => void;
  setActiveCompanion: (companion: Companion | null) => Promise<void>;
  /** Unlock a companion found on the Map into the circle (does not switch active). Resolves false if you have no companion yet or persistence fails. */
  unlockCompanion: (companion: Companion) => Promise<boolean>;
  /** Save the explorer's look: localStorage for guests, PATCH /api/account for signed-in accounts. */
  setAvatar: (avatar: AvatarConfig) => Promise<void>;
  /** Save one companion's colour and hat. */
  setCompanionLook: (companionId: string, look: CompanionLook) => Promise<void>;
  view: ViewType;
  setView: (view: ViewType) => void;
  setEditingEntry: (entry: Entry | null) => void;
  setIsRecording: (isRecording: boolean) => void;
  setIsProcessing: (isProcessing: boolean) => void;
  setTranscription: (transcription: string | null) => void;
  user: User;
  setUser: (user: User) => void;
  manualInit: () => void;
  /**
   * True once stored state and the session cookie have both been resolved. Until then
   * UIs must show a loading state instead of guessing a companion or a view.
   */
  isHydrated: boolean;
}

export const GlobalStateContext = createContext<GlobalState | undefined>(undefined);

const ANONYMOUS_PREFIX = 'anon-';

/** Companion state sometimes arrives as a legacy object ({id,...}) and sometimes as a bare id. */
function resolveCompanionId(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id?: unknown }).id;
    return typeof id === 'string' ? id : null;
  }
  return null;
}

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
            ...(l.website ? { website: l.website } : {}),
            ...(l.unclaimed !== undefined ? { unclaimed: l.unclaimed === true } : {}),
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
            id: l.id || l._id,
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
            ...(l.website ? { website: l.website } : {}),
            ...(l.unclaimed !== undefined ? { unclaimed: l.unclaimed === true } : {}),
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
  const [isInitialized, setIsInitialized] = useState(true); // Start as already initialized
  const [isLoading, setIsLoading] = useState(false); // Start as not loading
  const [isRecording, setIsRecordingState] = useState(initialState?.isRecording ?? false);
  const [userState, setUserStateData] = useState<User>({
    userId: initialState?.userId ?? '',
    pseudonym: initialState?.pseudonym ?? '',
    email: initialState?.email ?? '',
    phone: initialState?.phone ?? '',
    isAnonymous: initialState?.isAnonymous ?? true,
    connectedLoobricates: initialState?.connectedLoobricates ?? [],
    activeCompanion: resolveCompanionId(initialState?.activeCompanion) ?? null,
    activeLoobricate: initialState?.activeLoobricate ?? null,
    hasChosenCompanion: initialState?.hasChosenCompanion ?? false,
    discoveredCompanions: normalizeCompanionIds(initialState?.discoveredCompanions),
    avatar: normalizeAvatar(initialState?.avatar),
    companionLooks: normalizeCompanionLooks(initialState?.companionLooks),
    omiUid: initialState?.omiUid ?? undefined,
  });
  const [currentView, setCurrentView] = useState<ViewType>(initialState?.view ?? 'Map');
  const [isHydrated, setIsHydrated] = useState(false);
  const lastProcessedStateRef = useRef<string>('');
  const isDev = process.env.NODE_ENV === 'development';
  const initializationAttemptedRef = useRef(false);

  // Create a ref outside of useEffect
  const prevStateRef = useRef<string | null>(null);

  // Move all state initialization to a separate function that can be called later
  // after the app has already rendered
  const initializeStateFromStorage = useCallback(() => {
    if (initializationAttemptedRef.current) return;
    initializationAttemptedRef.current = true;
    // A caller that seeded an initial user (tests, server snapshots) owns the state.
    if (initialState?.userId) return;
    
    if (isDev) {
      console.log('[GlobalStateContext] Lazy initialization triggered');
    }
    
    try {
      // Only attempt localStorage access within try/catch
      const storedState = localStorage.getItem('userState');
      const isLoggedIn = localStorage.getItem('isLoggedIn');
      
      if (storedState && isLoggedIn === 'true') {
        try {
          const parsedState = JSON.parse(storedState) as Partial<User>;
          if (parsedState?.userId) {
            const storedActive = resolveCompanionId(parsedState.activeCompanion);
            const storedDiscovered = normalizeCompanionIds(parsedState.discoveredCompanions);
            if (storedActive && !storedDiscovered.includes(storedActive)) storedDiscovered.push(storedActive);
            if (isDev) {
              console.log('[GlobalStateContext] Setting state from localStorage:', {
                userId: parsedState.userId,
                isAnonymous: false
              });
            }

            setUserStateData(prev => ({
              ...prev,
              ...parsedState as User,
              activeCompanion: storedActive,
              discoveredCompanions: storedDiscovered,
              hasChosenCompanion: !!parsedState.hasChosenCompanion || !!storedActive,
              avatar: normalizeAvatar(parsedState.avatar ?? prev.avatar),
              companionLooks: normalizeCompanionLooks(parsedState.companionLooks ?? prev.companionLooks),
              isAnonymous: false
            }));
          }
        } catch (e) {
          console.error('[GlobalStateContext] Failed to parse stored state:', e);
        }
      } else if (FEATURES.guestAccess) {
        // If not logged in, restore the anonymous demo companion (if any) and
        // mark the session anonymous. Guest state is ignored when guest access is off.
        let restored: Partial<User> = { isAnonymous: true };
        try {
          const raw = localStorage.getItem('anonymousUserState');
          if (raw) {
            const parsed = JSON.parse(raw) as {
              activeCompanion?: unknown;
              discoveredCompanions?: unknown;
              hasChosenCompanion?: unknown;
              avatar?: unknown;
              companionLooks?: unknown;
            };
            // The avatar can be saved without a companion, so restore it independently.
            if (parsed.avatar !== undefined) {
              restored = { ...restored, avatar: normalizeAvatar(parsed.avatar) };
            }
            if (parsed.companionLooks !== undefined) {
              restored = { ...restored, companionLooks: normalizeCompanionLooks(parsed.companionLooks) };
            }
            const activeRaw = parsed.activeCompanion;
            const activeId =
              typeof activeRaw === 'string'
                ? activeRaw
                : activeRaw && typeof activeRaw === 'object' && 'id' in activeRaw
                  ? String((activeRaw as { id: unknown }).id)
                  : null;
            const ids = Array.isArray(parsed.discoveredCompanions)
              ? parsed.discoveredCompanions
                  .map((entry) => {
                    if (typeof entry === 'string') return entry;
                    if (entry && typeof entry === 'object' && 'id' in entry) {
                      return String((entry as { id: unknown }).id);
                    }
                    return '';
                  })
                  .filter(Boolean)
              : [];
            if (activeId && !ids.includes(activeId)) ids.push(activeId);
            if (activeId || ids.length) {
              restored = {
                ...restored,
                isAnonymous: true,
                activeCompanion: activeId,
                discoveredCompanions: ids,
                hasChosenCompanion: !!parsed.hasChosenCompanion || !!activeId,
              };
            }
          }
        } catch {
          // Ignore corrupt demo state; start fresh.
        }
        setUserStateData(prev => ({
          ...prev,
          ...restored,
          isAnonymous: true
        }));
      }
    } catch (error) {
      console.error('[GlobalStateContext] Error accessing localStorage:', error);
    }
  }, [isDev]);

  // When a guest becomes an account, move their bond and unlocks onto the account once.
  // Resolves the state fields to apply, or null when there is nothing to carry over.
  const carryOverGuestCompanion = useCallback(
    async (accountUserId: string): Promise<Partial<User> | null> => {
      if (typeof window === 'undefined') return null;
      let raw: string | null = null;
      try {
        raw = localStorage.getItem('anonymousUserState');
      } catch {
        return null;
      }
      if (!raw) return null;
      let parsed: { activeCompanion?: unknown; discoveredCompanions?: unknown } = {};
      try {
        parsed = JSON.parse(raw);
      } catch {
        return null;
      }
      const guestActive = resolveCompanionId(parsed.activeCompanion);
      const canonical = guestActive ? getCompanionById(guestActive) : undefined;
      if (!canonical || canonical.isBaseCompanion) return null;

      const guestUnlocked = Array.from(
        new Set([canonical.id, ...normalizeCompanionIds(parsed.discoveredCompanions)])
      ).filter((id) => {
        const companion = getCompanionById(id);
        return !!companion && !companion.isBaseCompanion;
      });

      try {
        const response = await fetch(
          `/api/users/${encodeURIComponent(accountUserId)}/companions`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              activeCompanion: { id: canonical.id },
              discoveredCompanions: guestUnlocked,
              hasChosenCompanion: true,
            }),
          }
        );
        if (!response.ok) return null;

        // The guest record has served its purpose as a companion record; keep any avatar.
        try {
          const leftover = { ...(JSON.parse(raw) as Record<string, unknown>) };
          delete leftover.activeCompanion;
          delete leftover.discoveredCompanions;
          delete leftover.hasChosenCompanion;
          if (Object.keys(leftover).length > 0) {
            localStorage.setItem('anonymousUserState', JSON.stringify(leftover));
          } else {
            localStorage.removeItem('anonymousUserState');
          }
        } catch {
          // Ignore storage cleanup failure; the account record is already saved.
        }

        return {
          activeCompanion: canonical.id,
          discoveredCompanions: guestUnlocked,
          hasChosenCompanion: true,
        };
      } catch {
        // Keep the guest record so the carry-over can be retried on the next load.
        return null;
      }
    },
    []
  );

  // Restore the session from the httpOnly cookie on every load. The UI used to trust only
  // localStorage, so a valid session could still look signed out after a reload.
  // This also finishes hydration, so UIs know when it is safe to pick a companion or view.
  useEffect(() => {
    let cancelled = false;
    initializeStateFromStorage();

    const loadSession = async () => {
      try {
        const r = await fetch('/api/auth/session', { cache: 'no-store' });
        const data = r.ok ? await r.json() : null;
        const user = data?.user;
        if (
          cancelled ||
          !user ||
          !user.userId ||
          (user.isAnonymous && !FEATURES.guestAccess) ||
          String(user.userId).startsWith('anon-')
        ) return;

        const nextActive = resolveCompanionId(user.activeCompanion);
        const nextDiscovered = normalizeCompanionIds(user.discoveredCompanions);
        if (nextActive && !nextDiscovered.includes(nextActive)) nextDiscovered.push(nextActive);

        // A guest who just became an account brings their companion and unlocks along.
        // Only when the account itself has no companion yet — never overwrite one.
        let carried: Partial<User> | null = null;
        if (!nextActive && !user.hasChosenCompanion) {
          carried = await carryOverGuestCompanion(String(user.userId));
        }
        if (cancelled) return;

        const carriedActive = carried ? resolveCompanionId(carried.activeCompanion) : null;
        const carriedDiscovered = carried
          ? normalizeCompanionIds(carried.discoveredCompanions)
          : [];
        const finalActive = carriedActive ?? nextActive;
        const finalDiscovered = carriedActive ? carriedDiscovered : nextDiscovered;

        setUserStateData(prev => {
          const sameUser = !!prev.userId && String(prev.userId) === String(user.userId);
          // The server session is authoritative. Never inherit another account's
          // companion or Loobricate state from localStorage when the account changes.
          return {
            ...prev,
            userId: user.userId,
            pseudonym: user.pseudonym || 'Explorer',
            email: user.email || '',
            phone: user.phone || '',
            isAnonymous: false,
            connectedLoobricates: user.connectedLoobricates || [],
            activeCompanion: finalActive,
            activeLoobricate: sameUser ? prev.activeLoobricate ?? null : null,
            hasChosenCompanion:
              !!carriedActive || !!user.hasChosenCompanion || !!finalActive,
            discoveredCompanions: finalDiscovered,
            avatar: normalizeAvatar(user.avatar),
            companionLooks: normalizeCompanionLooks(user.companionLooks),
            omiUid: sameUser ? prev.omiUid : undefined,
            createdAt: user.createdAt ?? (sameUser ? prev.createdAt ?? null : null),
            isProcessing: sameUser ? prev.isProcessing ?? false : false,
            transcription: sameUser ? prev.transcription ?? null : null,
          };
        });
      } catch {
        // Offline or session endpoint unavailable: keep whatever localStorage restored.
      } finally {
        if (!cancelled) setIsHydrated(true);
      }
    };

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, [initializeStateFromStorage, carryOverGuestCompanion]);

  // A guest can also become an account without a page reload (magic-link sign-in on
  // the same tab), so carry the bond over whenever a signed-in account has none yet.
  useEffect(() => {
    if (!isHydrated) return;
    const uid = userState.userId;
    if (!uid || userState.isAnonymous || uid.startsWith(ANONYMOUS_PREFIX)) return;
    if (resolveCompanionId(userState.activeCompanion) || userState.hasChosenCompanion) return;
    let cancelled = false;
    carryOverGuestCompanion(uid)
      .then((carried) => {
        if (!cancelled && carried) setUserStateData(prev => ({ ...prev, ...carried }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    isHydrated,
    userState.userId,
    userState.isAnonymous,
    userState.activeCompanion,
    userState.hasChosenCompanion,
    carryOverGuestCompanion,
  ]);

  // Expose the initialization function to components
  const manualInit = useCallback(() => {
    if (!initializationAttemptedRef.current) {
      initializeStateFromStorage();
    }
  }, [initializeStateFromStorage]);

  // If there's initialState, use it immediately
  useEffect(() => {
    if (initialState && !initializationAttemptedRef.current) {
      initializationAttemptedRef.current = true;
      if (isDev) {
        console.log('[GlobalStateContext] Using provided initialState');
      }
    }
  }, [initialState, isDev]);

  // Drastically simplify the persistence effect
  useEffect(() => {
    if (userState.userId && !userState.userId.startsWith(ANONYMOUS_PREFIX) && !userState.isAnonymous) {
      try {
        const newStateJSON = JSON.stringify(userState);
        
        // Only save if the state has actually changed
        if (lastProcessedStateRef.current !== newStateJSON) {
          if (isDev) {
            console.log('Persisting user state to localStorage:', {
              userId: userState.userId,
              isAnonymous: userState.isAnonymous
            });
          }
          
          localStorage.setItem('userState', newStateJSON);
          localStorage.setItem('isLoggedIn', 'true');
          lastProcessedStateRef.current = newStateJSON;
        }
      } catch (error) {
        console.error('Error persisting state:', error);
      }
    }
  }, [userState, isDev]);

  const setSessionId = (id: string | null) => {
    setSessionIdState(id);
    try {
      if (id) {
        localStorage.setItem('sessionId', id);
      } else {
        localStorage.removeItem('sessionId');
      }
    } catch (error) {
      console.error('Error updating sessionId in localStorage:', error);
    }
  };

  const setUserState = (
    newState: Partial<User> | null | ((prev: User) => Partial<User>)
  ) => {
    if (newState === null) {
      clearUserState();
      return;
    }

    if (isDev && typeof newState !== 'function') {
      console.log('[GlobalStateContext] Setting new user state:', {
        userId: newState.userId,
        isAnonymous: newState.isAnonymous
      });
    }
    
    setUserStateData(prev => {
      const resolved = typeof newState === 'function' ? newState(prev) : newState;
      // A different account must start from a clean identity: merging would carry
      // the previous account's companion, circle and Loobricates across.
      const switchingUser =
        !!resolved.userId && !!prev.userId && String(resolved.userId) !== String(prev.userId);
      const base = switchingUser
        ? {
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
            omiUid: undefined,
            createdAt: null,
            isProcessing: false,
            transcription: null,
          }
        : prev;
      // Companion state can arrive as a legacy object or a bare id — store the id.
      const nextActive = resolveCompanionId(resolved.activeCompanion);
      const nextDiscovered = normalizeCompanionIds(
        resolved.discoveredCompanions ?? base.discoveredCompanions
      );
      if (nextActive && !nextDiscovered.includes(nextActive)) nextDiscovered.push(nextActive);
      // Create updated state with all fields
      const updated = { 
        ...base, 
        ...resolved,
        // Ensure all required fields are present
        connectedLoobricates: resolved.connectedLoobricates || base.connectedLoobricates || [],
        discoveredCompanions: nextDiscovered.length ? nextDiscovered : normalizeCompanionIds(base.discoveredCompanions),
        activeCompanion: nextActive ?? resolveCompanionId(base.activeCompanion) ?? null,
        hasChosenCompanion: (resolved.hasChosenCompanion ?? base.hasChosenCompanion ?? false) || !!nextActive,
        avatar: resolved.avatar !== undefined ? normalizeAvatar(resolved.avatar) : base.avatar,
        companionLooks: resolved.companionLooks !== undefined
          ? normalizeCompanionLooks(resolved.companionLooks)
          : base.companionLooks,
        isProcessing: resolved.isProcessing ?? base.isProcessing ?? false,
        transcription: resolved.transcription ?? base.transcription ?? null
      };
      
      // Handle isAnonymous flag properly
      if (resolved.isAnonymous !== undefined) {
        updated.isAnonymous = resolved.isAnonymous;
      } else if (resolved.userId && resolved.userId.length > 0) {
        updated.isAnonymous = false;
      }
      
      return updated;
    });
  };

  const clearUserState = () => {
    try {
      localStorage.removeItem('userState');
      localStorage.removeItem('isLoggedIn');
      localStorage.removeItem('sessionId');
    } catch (error) {
      console.error('Error clearing localStorage:', error);
    }
    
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
      avatar: { ...DEFAULT_AVATAR },
      companionLooks: {},
      omiUid: undefined,
    });
    
    if (isDev) {
      console.log('User state cleared');
    }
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

  // Hydrate the signed-in user's communities from the server. The login response only
  // carries raw id strings, which the Add tab used to filter out (empty dropdown).
  useEffect(() => {
    const uid = userState.userId;
    if (!uid || uid.startsWith(ANONYMOUS_PREFIX) || userState.isAnonymous) return;
    let cancelled = false;
    fetchConnectedLoobricates(uid)
      .then((list) => {
        // Never clobber a list we already have (initial state, earlier hydration) with an
        // empty/failed response; only fill in when the server actually returned communities.
        if (!cancelled && list.length) setConnectedLoobricates(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userState.userId, userState.isAnonymous]);

  const isAnonymousSession = () =>
    userState.isAnonymous || !userState.userId || userState.userId.startsWith(ANONYMOUS_PREFIX);

  const readAnonymousState = (): Record<string, unknown> => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem('anonymousUserState');
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };

  const saveAnonymousCompanionState = (active: Companion | null, ids: string[], chosen: boolean) => {
    if (typeof window === 'undefined') return;
    try {
      if (!active) {
        // A saved avatar outlives the companion — only drop the record if there is nothing left to keep.
        const existing = readAnonymousState();
        if (existing.avatar !== undefined) {
          localStorage.setItem(
            'anonymousUserState',
            JSON.stringify({ ...existing, activeCompanion: null, discoveredCompanions: ids, hasChosenCompanion: chosen })
          );
        } else {
          localStorage.removeItem('anonymousUserState');
        }
        return;
      }
      localStorage.setItem(
        'anonymousUserState',
        JSON.stringify({
          ...readAnonymousState(),
          activeCompanion: active,
          discoveredCompanions: ids,
          hasChosenCompanion: chosen,
        })
      );
    } catch (err) {
      console.warn('Could not persist anonymous companion state:', err);
    }
  };

  /**
   * Save the explorer's avatar. Guests keep it in localStorage (merged into the anonymous
   * record so it survives alongside the companion); signed-in accounts PATCH /api/account,
   * which also refreshes the session cookie. Rolls back the optimistic update on failure.
   */
  const setAvatar = async (next: AvatarConfig): Promise<void> => {
    const normalized = normalizeAvatar(next);
    const previous = userState.avatar ?? { ...DEFAULT_AVATAR };
    setUserStateData(prev => ({ ...prev, avatar: normalized }));

    if (isAnonymousSession()) {
      try {
        localStorage.setItem(
          'anonymousUserState',
          JSON.stringify({ ...readAnonymousState(), avatar: normalized })
        );
      } catch (err) {
        console.warn('Could not persist anonymous avatar:', err);
      }
      return;
    }

    const maxRetries = 2;
    let lastError: unknown = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          await new Promise(resolve => setTimeout(resolve, 700 * attempt));
        }
        const response = await fetch('/api/account', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ avatar: normalized }),
        });
        if (response.ok) {
          return;
        }
        const errorText = await response.text().catch(() => '');
        lastError = new Error(errorText || `Avatar update failed (${response.status})`);
      } catch (error) {
        lastError = error;
      }
    }

    console.error('Failed to update avatar:', lastError);
    setUserStateData(prev => ({ ...prev, avatar: previous }));
    throw lastError instanceof Error ? lastError : new Error('Could not save avatar.');
  };

  const setCompanionLook = async (companionId: string, look: CompanionLook): Promise<void> => {
    const normalized = normalizeCompanionLook(look);
    const previous = userState.companionLooks ?? {};
    const nextLooks = { ...previous, [companionId]: normalized };
    setUserStateData(prev => ({ ...prev, companionLooks: nextLooks }));

    if (isAnonymousSession()) {
      try {
        localStorage.setItem(
          'anonymousUserState',
          JSON.stringify({ ...readAnonymousState(), companionLooks: nextLooks })
        );
      } catch (err) {
        console.warn('Could not persist anonymous companion look:', err);
      }
      return;
    }

    try {
      const response = await fetch('/api/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companionLooks: nextLooks }),
      });
      if (response.ok) return;
      throw new Error(`Companion look update failed (${response.status})`);
    } catch (error) {
      setUserStateData(prev => ({ ...prev, companionLooks: previous }));
      throw error instanceof Error ? error : new Error('Could not save companion look.');
    }
  };

  // Shared persistence for the bond and circle: optimistic local state, then the server
  // for signed-in accounts (with retries). Rolls back if the server write ultimately fails.
  const persistCompanionState = async (
    companion: Companion,
    nextDiscovered: string[],
    hasChosen: boolean,
    rollbackState: User
  ) => {
    const canonical = getCompanionById(companion.id) || companion;
    const previousAnonymousRaw =
      typeof window !== 'undefined' ? localStorage.getItem('anonymousUserState') : null;

    setUserStateData(prev => ({
      ...prev,
      activeCompanion: canonical.id,
      discoveredCompanions: nextDiscovered,
      hasChosenCompanion: hasChosen,
    }));

    if (isAnonymousSession()) {
      saveAnonymousCompanionState(canonical, nextDiscovered, hasChosen);
      return;
    }

    const updateData = {
      activeCompanion: canonical,
      discoveredCompanions: nextDiscovered,
      hasChosenCompanion: hasChosen,
    };

    const maxRetries = 2;
    let lastError: unknown = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          console.log(`GlobalStateContext: retrying companion update (attempt ${attempt}/${maxRetries})...`);
          await new Promise(resolve => setTimeout(resolve, 700 * attempt));
        }
        const response = await fetch(`/api/users/${userState.userId}/companions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updateData),
        });
        if (response.ok) {
          console.log('Successfully updated companion preference');
          return;
        }
        const errorText = await response.text().catch(() => '');
        lastError = new Error(errorText || `Companion update failed (${response.status})`);
      } catch (error) {
        lastError = error;
      }
    }

    console.error('Failed to update companion preference:', lastError);
    setUserStateData(rollbackState);
    if (isAnonymousSession()) {
      try {
        if (previousAnonymousRaw == null) localStorage.removeItem('anonymousUserState');
        else localStorage.setItem('anonymousUserState', previousAnonymousRaw);
      } catch {
        // ignore storage cleanup failure
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Could not save companion.');
  };

  /**
   * Set the active companion. The first bond happens once during onboarding and must be
   * a starter; afterwards you can only walk with companions already in discoveredCompanions.
   */
  const setActiveCompanion = async (companion: Companion | null) => {
    if (!companion) {
      setUserStateData(prev => ({
        ...prev,
        activeCompanion: null,
        hasChosenCompanion: false,
      }));
      return;
    }

    const canonical = getCompanionById(companion.id) || companion;
    const existingIds = normalizeCompanionIds(userState.discoveredCompanions);
    const activeId = resolveCompanionId(userState.activeCompanion);
    // A legacy active companion always counts as unlocked.
    if (activeId && !existingIds.includes(activeId)) existingIds.push(activeId);
    const isFirstBond = !userState.hasChosenCompanion && !activeId;

    if (isFirstBond && !isStarterCompanion(canonical.id) && !existingIds.includes(canonical.id)) {
      throw new Error('Your first companion is one of the three starters at sign-up.');
    }
    if (!isFirstBond && !existingIds.includes(canonical.id)) {
      throw new Error(`${canonical.name} is still wild. Unlock them on the Map first.`);
    }

    const nextDiscovered = Array.from(new Set([...existingIds, canonical.id]));
    await persistCompanionState(canonical, nextDiscovered, true, userState);
  };

  /**
   * Unlock a wild companion found on the Map: they join discoveredCompanions but the
   * active companion stays whoever you are already walking with.
   */
  const unlockCompanion = async (companion: Companion): Promise<boolean> => {
    const canonical = getCompanionById(companion.id);
    if (!canonical) return false;

    const existingIds = normalizeCompanionIds(userState.discoveredCompanions);
    if (existingIds.includes(canonical.id)) return true;

    const activeId = resolveCompanionId(userState.activeCompanion);
    const activeCompanionData = getCompanionById(activeId);
    if (!userState.hasChosenCompanion || !activeCompanionData) {
      throw new Error('Choose your first companion before unlocking others.');
    }

    const nextDiscovered = Array.from(new Set([...existingIds, canonical.id]));
    try {
      await persistCompanionState(activeCompanionData, nextDiscovered, true, userState);
      return true;
    } catch (error) {
      console.error('unlockCompanion failed:', error);
      return false;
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
    isProcessing: userState.isProcessing ?? false,
    transcription: userState.transcription ?? null,
    userState,
    setIsRecording,
    setSessionId,
    setUserState,
    clearUserState,
    setActiveLoobricate,
    setConnectedLoobricates,
    setActiveCompanion,
    unlockCompanion,
    setAvatar,
    setCompanionLook,
    view: currentView,
    setView: handleViewChange,
    setEditingEntry,
    setIsProcessing,
    setTranscription,
    user: userState,
    setUser: setUserState,
    // Add the manual init function
    manualInit,
    isHydrated
  };

  return (
    <GlobalStateContext.Provider value={value}>
      {children}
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
