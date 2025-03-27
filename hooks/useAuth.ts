import { useState, useEffect, useCallback, useRef } from 'react';
import { useGlobalState } from '../components/GlobalStateContext';
import { useRouter } from 'next/navigation';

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
};

/**
 * Custom hook for auth state management with stable state transitions
 */
export const useAuth = () => {
  const instanceId = useRef(`auth-hook-${++hookInstanceCount}`);
  const isDev = process.env.NODE_ENV === 'development';
  
  console.log(`[useAuth ${instanceId.current}] Hook initialized`, isDev ? '(development mode)' : '');
  
  const { userState, setUserState, setSessionId } = useGlobalState();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(authManager.initialized);
  const router = useRouter();
  
  const hasInitializedRef = useRef(false);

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
   * Load user state from localStorage on component mount
   */
  useEffect(() => {
    if (isDev) {
      console.log(`[useAuth ${instanceId.current}] Auth init effect triggered:`, { 
        isInitialized: authManager.initialized,
        isInitializing: authManager.initializing,
        hasInitializedLocal: hasInitializedRef.current,
        userState: userState ? { 
          userId: userState.userId, 
          isAnonymous: userState.isAnonymous,
          hasActiveCompanion: !!userState.activeCompanion 
        } : null
      });
    }
    
    // Add listener for manager state changes
    const removeListener = authManager.addListener(() => {
      if (isDev) {
        console.log(`[useAuth ${instanceId.current}] Auth manager state changed`);
      }
      setAuthReady(authManager.initialized);
    });
    
    // Skip if already initialized globally or locally
    if (authManager.initialized || hasInitializedRef.current) {
      if (isDev) {
        console.log(`[useAuth ${instanceId.current}] Already initialized, setting authReady=true`);
      }
      setAuthReady(true);
      return removeListener;
    }

    // Skip if initialization is in progress elsewhere
    if (authManager.initializing) {
      if (isDev) {
        console.log(`[useAuth ${instanceId.current}] Initialization in progress elsewhere, waiting...`);
      }
      
      // Set up polling to prevent deadlocks
      const checkInterval = setInterval(() => {
        if (authManager.initialized) {
          if (isDev) {
            console.log(`[useAuth ${instanceId.current}] Global auth initialization completed`);
          }
          setAuthReady(true);
          clearInterval(checkInterval);
        }
      }, isDev ? 100 : 250); // Faster polling in development
      
      return () => {
        if (isDev) {
          console.log(`[useAuth ${instanceId.current}] Cleaning up initialization polling`);
        }
        clearInterval(checkInterval);
        removeListener();
      };
    }
    
    // Start initialization
    if (isDev) {
      console.log(`[useAuth ${instanceId.current}] Starting auth initialization...`);
    }
    authManager.initializing = true;
    hasInitializedRef.current = true;
    
    const initializeAuth = async () => {
      try {
        // Skip server-side
        if (typeof window === 'undefined') {
          if (isDev) {
            console.log(`[useAuth ${instanceId.current}] Server-side, skipping initialization`);
          }
          return;
        }
        
        // Get stored state with error handling
        let storedUserState = null;
        let isLoggedIn = false;
        
        try {
          storedUserState = localStorage.getItem('userState');
          isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
        } catch (e) {
          console.error(`[useAuth ${instanceId.current}] Error accessing localStorage:`, e);
        }
        
        if (isDev) {
          console.log(`[useAuth ${instanceId.current}] Found stored state:`, { 
            hasStoredState: !!storedUserState, 
            isLoggedIn,
            hasActiveCompanion: storedUserState ? JSON.parse(storedUserState)?.activeCompanion : null
          });
        }
        
        // Process stored user state
        if (storedUserState && isLoggedIn) {
          try {
            const parsedUserState = JSON.parse(storedUserState);
            
            // Only update if valid user state exists
            if (parsedUserState && parsedUserState.userId) {
              if (isDev) {
                console.log(`[useAuth ${instanceId.current}] Setting user state from storage:`, {
                  userId: parsedUserState.userId,
                  isAnonymous: parsedUserState.isAnonymous,
                  hasActiveCompanion: !!parsedUserState.activeCompanion
                });
              }
              
              // Generate a new session for this browser instance
              const newSessionId = generateSessionId();
              
              // Update global state
              setUserState(parsedUserState);
              setSessionId(newSessionId);
              
              // Allow state to settle
              await new Promise(resolve => setTimeout(resolve, isDev ? 50 : 100));
            } else {
              if (isDev) {
                console.log(`[useAuth ${instanceId.current}] Invalid stored user state`);
              }
            }
          } catch (e) {
            console.error(`[useAuth ${instanceId.current}] Error parsing stored state:`, e);
          }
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
    };
    
    // Start initialization process
    initializeAuth();
    
    // Clean up
    return () => {
      if (isDev) {
        console.log(`[useAuth ${instanceId.current}] Auth hook cleanup`);
      }
      removeListener();
    };
  }, [instanceId, setUserState, setSessionId, generateSessionId, userState, isDev]);

  /**
   * Force refresh auth state by re-reading localStorage
   * Useful for debugging or resolving auth state sync issues
   */
  const refreshAuthState = useCallback(async () => {
    console.log(`[useAuth ${instanceId.current}] Manually refreshing auth state`);
    
    try {
      // Get stored state
      const storedUserState = localStorage.getItem('userState');
      const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
      
      if (storedUserState && isLoggedIn) {
        const parsedUserState = JSON.parse(storedUserState);
        
        if (parsedUserState && parsedUserState.userId) {
          if (isDev) {
            console.log(`[useAuth ${instanceId.current}] Setting user state from storage during refresh`);
          }
          setUserState(parsedUserState);
          
          // Also update session ID
          const newSessionId = generateSessionId();
          setSessionId(newSessionId);
          
          return true;
        }
      } else {
        if (isDev) {
          console.log(`[useAuth ${instanceId.current}] No valid stored auth state found during refresh`);
        }
        return false;
      }
    } catch (e) {
      console.error(`[useAuth ${instanceId.current}] Error during refresh:`, e);
      return false;
    }
  }, [setUserState, setSessionId, generateSessionId, instanceId, isDev]);

  /**
   * Login with credentials
   */
  const login = useCallback(async (credentials: string | { pseudonym: string; password: string; isAnonymous?: boolean }) => {
    console.log(`[useAuth ${instanceId.current}] Login attempt`);
    setError(null);
    setIsLoading(true);
    
    try {
      // Handle both string and object-based login
      const pseudonym = typeof credentials === 'string' ? credentials : credentials.pseudonym;
      const password = typeof credentials === 'string' ? '' : credentials.password;
      const isAnonymous = typeof credentials === 'string' ? false : credentials.isAnonymous || false;

      // API call to verify credentials
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          pseudonym: pseudonym.trim(), 
          password,
          isAnonymous 
        }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        const errorMsg = data.error || "Login failed";
        console.error(`[useAuth ${instanceId.current}] Login error:`, errorMsg);
        setError(errorMsg);
        setIsLoading(false);
        return { success: false, error: errorMsg };
      }

      if (isDev) {
        console.log(`[useAuth ${instanceId.current}] Login successful:`, {
          userId: data.user?.userId || 'unknown',
          isAnonymous,
          hasActiveCompanion: !!data.user?.activeCompanion
        });
      }

      // Store the updated user state and mark as logged in
      if (data.user) {
        try {
          // Create complete user state
          const userWithCompanion = {
            ...data.user,
            isAnonymous, // Explicitly set anonymous state
            activeCompanion: data.user.activeCompanion || null,
            hasChosenCompanion: data.user.hasChosenCompanion || false,
            discoveredCompanions: data.user.discoveredCompanions || [],
            connectedLoobricates: data.user.connectedLoobricates || []
          };
          
          // 1. Update global state immediately
          setUserState(userWithCompanion);
          
          // 2. Set login flags in localStorage
          try {
            localStorage.setItem('isLoggedIn', 'true');
            localStorage.setItem('userState', JSON.stringify(userWithCompanion));
          } catch (storageError) {
            console.error(`[useAuth ${instanceId.current}] Error writing to storage:`, storageError);
          }
          
          // 3. Clear any anonymous companion data
          try {
            localStorage.removeItem('anonymousUserState');
          } catch (storageError) {
            console.error(`[useAuth ${instanceId.current}] Error clearing anonymous data:`, storageError);
          }

          // 4. Force a refresh of the auth state to ensure consistency
          await refreshAuthState();
        } catch (stateError) {
          console.error(`[useAuth ${instanceId.current}] Error updating user state:`, stateError);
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
  }, [instanceId, setUserState, refreshAuthState, isDev]);

  /**
   * Log out the current user
   */
  const logout = useCallback(() => {
    console.log(`[useAuth ${instanceId.current}] Logging out`);
    
    // 1. Clear localStorage first
    try {
      localStorage.removeItem('isLoggedIn');
      localStorage.removeItem('userState');
    } catch (e) {
      console.error(`[useAuth ${instanceId.current}] Error clearing localStorage:`, e);
    }
    
    // 2. Clear state
    setUserState(null);
    setSessionId(null);
    
    // 3. Redirect to home page
    router.push('/');
    
    console.log(`[useAuth ${instanceId.current}] Logout complete`);
  }, [setUserState, setSessionId, router, instanceId]);

  // Add companion state sync effect
  useEffect(() => {
    if (!userState?.userId || userState.isAnonymous) return;

    const syncCompanionState = async () => {
      try {
        const response = await fetch(`/api/users/${userState.userId}/data`);
        if (!response.ok) throw new Error('Failed to fetch user data');
        
        const data = await response.json();
        if (data.user) {
          // Only update if companion state has changed
          const currentCompanion = userState.activeCompanion;
          const newCompanion = data.user.activeCompanion;
          
          if (JSON.stringify(currentCompanion) !== JSON.stringify(newCompanion)) {
            console.log(`[useAuth ${instanceId.current}] Updating companion state:`, {
              from: currentCompanion?.name,
              to: newCompanion?.name
            });
            
            setUserState(prev => ({
              ...prev,
              activeCompanion: newCompanion,
              hasChosenCompanion: data.user.hasChosenCompanion ?? prev.hasChosenCompanion,
              discoveredCompanions: data.user.discoveredCompanions || prev.discoveredCompanions
            }));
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
  }, [userState?.userId, userState?.isAnonymous, setUserState]);

  // Modify the updateCompanion function
  const updateCompanion = useCallback(async (companion: any) => {
    try {
      console.log(`[useAuth ${instanceId.current}] Updating companion:`, companion?.name || 'unknown');
      
      if (!userState?.userId) {
        console.error(`[useAuth ${instanceId.current}] Can't update companion: No user state`);
        return false;
      }
      
      // Create updated state
      const updatedState = {
        ...userState,
        hasChosenCompanion: true,
        activeCompanion: companion
      };
      
      // 1. Update localStorage first
      try {
        localStorage.setItem('userState', JSON.stringify(updatedState));
      } catch (e) {
        console.error(`[useAuth ${instanceId.current}] Error saving companion to localStorage:`, e);
      }
      
      // 2. Update in-memory state
      setUserState(updatedState);
      
      // 3. Sync with server
      try {
        const response = await fetch(`/api/users/${userState.userId}/companion`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            companionId: companion.id,
            hasChosenCompanion: true
          })
        });
        
        if (!response.ok) {
          throw new Error('Failed to update companion on server');
        }
      } catch (error) {
        console.error(`[useAuth ${instanceId.current}] Error syncing companion with server:`, error);
      }
      
      console.log(`[useAuth ${instanceId.current}] Companion update complete`);
      return true;
    } catch (e) {
      console.error(`[useAuth ${instanceId.current}] Error updating companion:`, e);
      return false;
    }
  }, [setUserState, userState, instanceId]);
  
  // Calculate derived state
  const isAuthenticated = !!userState && !userState.isAnonymous;
  const isAnonymous = !!userState && userState.isAnonymous;
  
  // Log state changes for debugging
  useEffect(() => {
    console.log(`[useAuth ${instanceId.current}] Auth state updated:`, {
      isAuthenticated,
      isAnonymous,
      authReady,
      userId: userState?.userId
    });
  }, [isAuthenticated, isAnonymous, authReady, userState, instanceId]);
  
  return {
    user: userState,
    isAuthenticated,
    isAnonymous,
    isLoading,
    authReady,
    error,
    login,
    logout,
    updateCompanion,
    refreshAuthState,
  };
}; 