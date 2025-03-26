import { useState, useEffect, useCallback } from 'react';
import { useGlobalState } from '../components/GlobalStateContext';
import { useRouter } from 'next/navigation';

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

export const useAuth = () => {
  const { userState, setUserState, setSessionId } = useGlobalState();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const generateSessionId = useCallback(() => {
    return `session-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  }, []);

  // Load user state from localStorage on component mount
  useEffect(() => {
    try {
      const storedUserState = localStorage.getItem('userState');
      const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
      
      if (storedUserState && isLoggedIn) {
        const parsedUserState = JSON.parse(storedUserState);
        setUserState(parsedUserState);
        
        // Regenerate sessionId for this session
        const newSessionId = generateSessionId();
        setSessionId(newSessionId);
      }
    } catch (error) {
      console.error('[useAuth] Error loading user state from localStorage:', error);
    }
  }, [setUserState, setSessionId, generateSessionId]);

  const login = useCallback(async (pseudonym: string, password: string) => {
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pseudonym: pseudonym.trim(), password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Login failed");
      }

      // Set user data
      const hasExistingCompanion = data.user.activeCompanion || data.user.hasChosenCompanion;
      
      const userData: AuthUser = {
        userId: data.user._id,
        pseudonym: data.user.pseudonym,
        email: data.user.email || null,
        phone: data.user.phone || null,
        isAnonymous: false,
        hasChosenCompanion: hasExistingCompanion,
        activeCompanion: data.user.activeCompanion || null,
        discoveredCompanions: data.user.discoveredCompanions || [],
        connectedLoobricates: data.user.connectedLoobricates || []
      };

      setUserState(userData);
      
      const newSessionId = generateSessionId();
      setSessionId(newSessionId);
      
      // Save to localStorage
      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('userState', JSON.stringify(userData));
      
      return { success: true, hasExistingCompanion };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    } finally {
      setIsLoading(false);
    }
  }, [setUserState, setSessionId, generateSessionId]);

  const logout = useCallback(() => {
    // Clear user state
    setUserState(null);
    setSessionId(null);
    
    // Remove from localStorage
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('userState');
    
    // Redirect to home (optional)
    router.push('/');
  }, [setUserState, setSessionId, router]);

  const updateCompanion = useCallback((companion: any) => {
    try {
      const userStateStr = localStorage.getItem('userState');
      const userState = JSON.parse(userStateStr || '{}');
      
      const updatedState = {
        ...userState,
        hasChosenCompanion: true,
        activeCompanion: companion
      };
      
      setUserState(updatedState);
      localStorage.setItem('userState', JSON.stringify(updatedState));
      
      return true;
    } catch (error) {
      console.error('[useAuth] Error updating companion:', error);
      return false;
    }
  }, [setUserState]);

  const isAuthenticated = !!userState && !userState.isAnonymous;
  const isAnonymous = !!userState && userState.isAnonymous;
  
  return {
    user: userState,
    isAuthenticated,
    isAnonymous,
    isLoading,
    error,
    login,
    logout,
    updateCompanion,
  };
}; 