'use client';

import React, { useState, useEffect, useRef } from "react";
import { ModalProvider } from "./ModalContext";
import { useAuth } from "../hooks/useAuth";
import { LoginScreen } from "./LoginScreen";
import { AppSplash } from "./AppSplash";
import Script from 'next/script';

// PWA Service Worker Registration
const registerServiceWorker = () => {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator && window.location.hostname !== 'localhost') {
    window.addEventListener('load', function() {
      navigator.serviceWorker.register('/sw.js');
    });
  }
};

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const [showSplash, setShowSplash] = useState(true);
  const [showLogin, setShowLogin] = useState(false);
  const [appReady, setAppReady] = useState(false);
  // `/?signin=1` (or /?signin) forces the real sign-in screen even while the
  // visitor is browsing anonymously. The app auto-starts an anonymous session,
  // which used to make the LoginScreen unreachable and left "Sign In" buttons
  // looping back into anonymous mode.
  const [forceLogin, setForceLogin] = useState(false);
  const { isAuthenticated, isAnonymous, authReady } = useAuth();
  const initialAuthChecked = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).has('signin')) {
      setForceLogin(true);
    }
  }, []);

  // If the visitor already has a real session, `?signin=1` should not trap them on the
  // sign-in screen — go straight to the app. Checked once so a signup that completes later
  // keeps the sign-in flow mounted (the starter companion picker lives inside it).
  useEffect(() => {
    if (!authReady || initialAuthChecked.current) return;
    initialAuthChecked.current = true;
    if (isAuthenticated) setForceLogin(false);
  }, [authReady, isAuthenticated]);

  // Initialize app state
  useEffect(() => {
    // Register service worker
    registerServiceWorker();
    
    // Set viewport height
    const setViewportHeight = () => {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
    };
    
    setViewportHeight();
    window.addEventListener('resize', setViewportHeight);
    
    return () => window.removeEventListener('resize', setViewportHeight);
  }, []);

  // Handle authentication and splash screen logic
  useEffect(() => {
    if (!authReady) return;
    
    // Anonymous browsing is the stable demo path; real login remains optional.
    if (isAuthenticated || isAnonymous) {
      setShowLogin(false);
    } else {
      // Need to show login after splash
      setShowLogin(true);
    }
  }, [authReady, isAuthenticated, isAnonymous]);

  // Handle splash screen completion
  const handleSplashComplete = () => {
    setShowSplash(false);
    
    // If authenticated, show the app, otherwise LoginScreen is already set to show
    if (authReady && (isAuthenticated || isAnonymous)) {
      setAppReady(true);
    }
  };

  // Handle successful login
  const handleLoginComplete = () => {
    setShowLogin(false);
    setForceLogin(false);
    setShowSplash(false);
    setAppReady(true);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.has('signin')) {
        params.delete('signin');
        params.delete('magic');
        const qs = params.toString();
        window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : ''));
      }
    }
  };

  // Rendering logic
  // 0. Wait for the session check before choosing between app and sign-in. Showing the
  // anonymous app immediately made arrivals from a magic link (or a signed-in reload)
  // flash guest state and risk saving the first-run companion bond as a guest.
  if (!authReady) {
    return <AppSplash onComplete={handleSplashComplete} />;
  }

  // 1. First show splash screen (skip it when the visitor explicitly asked to sign in)
  if (showSplash && !forceLogin) {
    return <AppSplash onComplete={handleSplashComplete} />;
  }
  
  // 2. After splash, show login if needed (or when explicitly requested). Once the real
  // sign-in screen is up it stays mounted until LoginScreen calls onComplete — signing up
  // flips isAuthenticated before the starter companion choice, and that choice renders
  // inside LoginScreen's SignUpScreen.
  if ((showLogin && !isAuthenticated && !isAnonymous) || (forceLogin && !appReady)) {
    return <LoginScreen onComplete={handleLoginComplete} />;
  }
  
  // 3. Finally, show the main app
  if (appReady || isAuthenticated || isAnonymous) {
    return (
      <ModalProvider>
        {children}
        
        {/* PWA install prompt script */}
        <Script 
          id="pwa-install-prompt" 
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              let deferredPrompt;
              window.addEventListener('beforeinstallprompt', (e) => {
                e.preventDefault();
                deferredPrompt = e;
                // Show your custom PWA install button or UI if needed
                if (window.showPWAInstallPrompt) {
                  window.showPWAInstallPrompt(true);
                }
              });
              
              // Add a function to the window to trigger the prompt when needed
              window.installPWA = () => {
                if (deferredPrompt) {
                  deferredPrompt.prompt();
                  deferredPrompt.userChoice.then((choiceResult) => {
                    if (choiceResult.outcome === 'accepted') {
                      console.log('User accepted the PWA installation');
                      if (window.showPWAInstallPrompt) {
                        window.showPWAInstallPrompt(false);
                      }
                    }
                    deferredPrompt = null;
                  });
                }
              };
            `
          }}
        />
      </ModalProvider>
    );
  }
  
  // Fallback loading state
  return (
    <div className="min-h-screen bg-background-primary flex items-center justify-center">
      <div className="text-center">
        <div className="animate-pulse text-2xl text-pink-300 mb-2">●●●</div>
        <p className="text-gray-400">Loading app...</p>
      </div>
    </div>
  );
} 