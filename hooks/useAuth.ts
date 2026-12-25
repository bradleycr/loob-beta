import { useState, useEffect, useCallback, useRef } from 'react';
import { useGlobalState } from '../components/GlobalStateContext';
import type { Companion } from '../components/GlobalStateContext';
import { useRouter } from 'next/navigation';
import { UserSession } from '@/lib/auth';
import { normalizeCompanionIds } from '@/lib/companions';
import { FEATURES } from '@/lib/featureFlags';

const companionIdOf = (value: unknown): string | null => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id?: unknown }).id;
    return typeof id === 'string' ? id : null;
  }
  return null;
};

// Singleton to guarantee global state consistency
class AuthStateManager {
  private static instance: AuthStateManager;
  private _initialized = false;
  private _initializing = false;
  private _authListeners: Function[] = [];

  // Private constructor for singleton
  private constructor() {}

  public static getInstance(): AuthStateManager {
    if (!AuthStateManager.instance) {
      AuthStateManager.instance = new AuthStateManager();
    }
    return AuthStateManager.instance;
  }

  // State getters
  get initialized() { return this._initialized; }
  get initializing() { return this._initializing; }
  
  // State setters with notification
  set initialized(value: boolean) {
    this._initialized = value;
    this.notifyListeners();
  }
  
  set initializing(value: boolean) {
    this._initializing = value;
    this.notifyListeners();
  }
  
  // Add listener for state changes
  public addListener(callback: Function) {
    this._authListeners.push(callback);
    return () => {
      this._authListeners = this._authListeners.filter(cb => cb !== callback);
    };
  }
  
  // Notify all listeners of state change
  private notifyListeners() {
    this._authListeners.forEach(callback => {
      try {
        callback();
      } catch (e) {
        console.error('Error in auth state listener:', e);
      }
    });
  }
}

// Get the singleton instance
const authManager = AuthStateManager.getInstance();

// Hook instance counter for debug
let hookInstanceCount = 0;

export type AuthUser = {
  userId: string;
  pseudonym: string;
  email: string | null;
  phone: string | null;
  isAnonymous: boolean;
  hasChosenCompanion: boolean;
  activeCompanion: any | null;
  discoveredCompanions: any[];
  connectedLoobricates: any[];
  avatar?: any;
};

/**
 * Custom hook for auth state management with stable state transitions
 */
export const useAuth = () => {
  const instanceId = useRef(`auth-hook-${++hookInstanceCount}`);
  const isDev = process.env.NODE_ENV === 'development';
  
  if (isDev) {
    console.log(`[useAuth ${instanceId.current}] Hook initialized`, '(development mode)');
  }
  
  const { userState, setUserState, setSessionId, setActiveCompanion } = useGlobalState();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(authManager.initialized);
  const router = useRouter();
  
  const hasInitializedRef = useRef(false);
  const initializationPromiseRef = useRef<Promise<void> | null>(null);

  /**
   * Generate a consistent session ID
   */
  const generateSessionId = useCallback(() => {
    return `session-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  }, []);

  // Add development-specific debug logging
  useEffect(() => {
    if (isDev) {
      console.log(`[useAuth ${instanceId.current}] Current state:`, {
        isAuthenticated: !!userState && !userState.isAnonymous,
        isAnonymous: !!userState && userState.isAnonymous,
        authReady,
        userId: userState?.userId,
        hasActiveCompanion: !!userState?.activeCompanion
      });
    }
  }, [isDev, userState, authReady, instanceId]);

  /**
   * Initialize auth state
   */
  const initializeAuth = useCallback(async () => {
    if (initializationPromiseRef.current) {
      return initializationPromiseRef.current;
    }

    initializationPromiseRef.current = (async () => {
      try {
        // Skip server-side
        if (typeof window === 'undefined') {
          if (isDev) {
            console.log(`[useAuth ${instanceId.current}] Server-side, skipping initialization`);
          }
          return;
        }
        
        // After a sign-out the session is already cleared; do not call the
        // session endpoint again (it would race the redirect and log a fetch error).
        try {
          if (window.sessionStorage.getItem('loob:signed-out') === '1') {
            window.sessionStorage.removeItem('loob:signed-out');
            return;
          }
        } catch {
          /* sessionStorage unavailable: fall through to the fetch */
        }

        // Fetch current session from API
        try {
          const response = await fetch('/api/auth/session');
          if (response.ok) {
            const data = await response.json();
            const sessionUser = data.user;
            const isUsableSession = Boolean(
              sessionUser?.userId &&
              !String(sessionUser.userId).startsWith('anon-') &&
              (FEATURES.guestAccess || !sessionUser.isAnonymous)
            );
            if (isUsableSession) {
              if (isDev) {
                console.log(`[useAuth ${instanceId.current}] Setting user state from session:`, {
                  userId: sessionUser.userId,
                  isAnonymous: sessionUser.isAnonymous,
                  hasActiveCompanion: !!sessionUser.activeCompanion
                });
              }
              
              // Generate a new session for this browser instance
              const newSessionId = generateSessionId();
              
              // Update global state
              setUserState(sessionUser);
              setSessionId(newSessionId);
            }
          }
        } catch (e) {
          console.error(`[useAuth ${instanceId.current}] Error fetching session:`, e);
        }
      } catch (e) {
        console.error(`[useAuth ${instanceId.current}] Error during auth initialization:`, e);
      } finally {
        if (isDev) {
          console.log(`[useAuth ${instanceId.current}] Auth initialization complete`);
        }
        authManager.initializing = false;
        authManager.initialized = true;
        setAuthReady(true);
      }
    })();

    return initializationPromiseRef.current;
  }, [setUserState, setSessionId, generateSessionId, instanceId, isDev]);

  // Initialize auth state on mount
  useEffect(() => {
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      initializeAuth();
    }
  }, [initializeAuth]);

  /**
   * Force refresh auth state
   */
  const refreshAuthState = useCallback(async () => {
    if (isDev) {
      console.log(`[useAuth ${instanceId.current}] Manually refreshing auth state`);
    }
    
    try {
      const response = await fetch('/api/auth/session');
      if (response.ok) {
        const data = await response.json();
        const sessionUser = data.user;
        const isUsableSession = Boolean(
          sessionUser?.userId &&
          !String(sessionUser.userId).startsWith('anon-') &&
          (FEATURES.guestAccess || !sessionUser.isAnonymous)
        );
        if (isUsableSession) {
          if (isDev) {
            console.log(`[useAuth ${instanceId.current}] Setting user state from session during refresh`);
          }
          
          // Update global state
          setUserState(sessionUser);
          
          // Update session ID
          const newSessionId = generateSessionId();
          setSessionId(newSessionId);
          
          return true;
        }
      }
      return false;
    } catch (e) {
      console.error(`[useAuth ${instanceId.current}] Error during refresh:`, e);
      return false;
    }
  }, [setUserState, setSessionId, generateSessionId, instanceId, isDev]);

  /**
   * Start or leave sessions. Accounts sign in with an emailed link from AuthPanel;
   * this hook keeps the anonymous guest entry (and refuses password-shaped attempts).
   */
  const login = useCallback(async (
    credentials: string | { pseudonym?: string; isAnonymous?: boolean }
  ) => {
    if (isDev) {
      console.log(`[useAuth ${instanceId.current}] Session entry attempt`);
    }
    setError(null);
    setIsLoading(true);
    
    try {
      const rawPseudonym = typeof credentials === 'string'
        ? credentials
        : (credentials.pseudonym ?? '');
      const pseudonym = rawPseudonym.trim();
      const isAnonymous = typeof credentials === 'string' ? false : credentials.isAnonymous || false;

      if (isAnonymous && typeof window !== 'undefined') {
        localStorage.removeItem('userState');
        localStorage.removeItem('isLoggedIn');
      }

      // Anonymous guest sessions only; account entry is handled by /api/auth/magic-link.
      if (isAnonymous && !FEATURES.guestAccess) {
        const errorMsg = 'Guest browsing is off. Sign in with an email link to continue.';
        setError(errorMsg);
        setIsLoading(false);
        return { success: false, error: errorMsg, code: 'guest_disabled' };
      }

      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pseudonym: pseudonym || undefined,
          isAnonymous
        }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        const errorMsg = data.error || "Login failed";
        console.error(`[useAuth ${instanceId.current}] Login error:`, errorMsg);
        setError(errorMsg);
        setIsLoading(false);
        return { success: false, error: errorMsg, code: data.code as string | undefined };
      }

      if (isDev) {
        console.log(`[useAuth ${instanceId.current}] Login successful:`, {
          userId: data.user?.userId || 'unknown',
          isAnonymous,
          hasActiveCompanion: !!data.user?.activeCompanion
        });
      }

      // Update global state with user data
      if (data.user) {
        setUserState(data.user);
        const newSessionId = generateSessionId();
        setSessionId(newSessionId);

        if (isAnonymous && typeof window !== 'undefined') {
          localStorage.removeItem('userState');
          localStorage.removeItem('isLoggedIn');
        }
      }

      setIsLoading(false);
      return { success: true, user: data.user };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Login failed";
      console.error(`[useAuth ${instanceId.current}] Login error:`, errorMsg);
      setError(errorMsg);
      setIsLoading(false);
      return { success: false, error: errorMsg };
    }
  }, [instanceId, setUserState, setSessionId, generateSessionId, isDev]);

  /**
   * Log out the current user
   */
  const logout = useCallback(async () => {
    if (isDev) {
      console.log(`[useAuth ${instanceId.current}] Logging out`);
    }
    
    try {
      // Call logout API endpoint
      await fetch('/api/auth/logout', { method: 'POST' });
      try {
        window.sessionStorage.setItem('loob:signed-out', '1');
      } catch {
        /* ignore */
      }
      
      // Clear state
      setUserState(null);
      setSessionId(null);
      
      // Redirect to home page. A full navigation drops in-flight requests and
      // picks up the signed-out marker so the session endpoint is not re-fetched.
      window.location.href = '/';
      
      if (isDev) {
        console.log(`[useAuth ${instanceId.current}] Logout complete`);
      }
    } catch (e) {
      console.error(`[useAuth ${instanceId.current}] Error during logout:`, e);
    }
  }, [setUserState, setSessionId, router, instanceId]);

  // Restore full companion state from the server. GlobalStateContext stores
  // activeCompanion as an id string while the API returns the full companion object, so
  // comparing raw values made every sync look like a change. Each update re-rendered the
  // provider (recreating setUserState), retriggering this effect in a tight loop that
  // kept resetting the splash timer. Compare the normalized ids instead, and keep the
  // effect itself keyed only to the signed-in user.
  const userStateRef = useRef(userState);
  const setUserStateRef = useRef(setUserState);
  useEffect(() => {
    userStateRef.current = userState;
    setUserStateRef.current = setUserState;
  }, [userState, setUserState]);

  useEffect(() => {
    if (!userState?.userId || userState.isAnonymous) return;

    const syncCompanionState = async () => {
      try {
        const response = await fetch(`/api/users/${userState.userId}/data`);
        if (!response.ok) throw new Error('Failed to fetch user data');
        
        const data = await response.json();
        if (data.user) {
          const current = userStateRef.current;
          const currentActive = companionIdOf(current.activeCompanion);
          const nextActive = companionIdOf(data.user.activeCompanion);
          const currentDiscovered = normalizeCompanionIds(current.discoveredCompanions);
          const nextDiscovered = normalizeCompanionIds(data.user.discoveredCompanions);
          const nextChosen = data.user.hasChosenCompanion ?? current.hasChosenCompanion;
          const changed =
            currentActive !== nextActive ||
            currentDiscovered.join('|') !== nextDiscovered.join('|') ||
            current.hasChosenCompanion !== nextChosen;

          if (changed) {
            if (isDev) {
              console.log(`[useAuth ${instanceId.current}] Updating companion state:`, {
                from: currentActive,
                to: nextActive
              });
            }

            setUserStateRef.current({
              activeCompanion: nextActive,
              hasChosenCompanion: nextChosen,
              discoveredCompanions: nextDiscovered
            });
          }
        }
      } catch (error) {
        console.error(`[useAuth ${instanceId.current}] Error syncing companion state:`, error);
      }
    };

    // Initial sync
    syncCompanionState();

    // Set up periodic sync every 30 seconds
    const syncInterval = setInterval(syncCompanionState, 30000);

    return () => clearInterval(syncInterval);
  }, [userState?.userId, userState?.isAnonymous, instanceId, isDev]);

  /**
   * Update the active companion for the current user
   */
  const updateCompanion = useCallback(async (companion: Companion | null) => {
    await setActiveCompanion(companion);
  }, [setActiveCompanion]);

  const hasAccount = Boolean(
    userState?.userId &&
    !String(userState.userId).startsWith('anon-') &&
    !userState.isAnonymous
  );

  return {
    user: userState,
    isAuthenticated: hasAccount,
    isAnonymous: FEATURES.guestAccess && !!userState?.isAnonymous,
    isLoading,
    error,
    authReady,
    login,
    logout,
    refreshAuthState,
    updateCompanion
  };
};