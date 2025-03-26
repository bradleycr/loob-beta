"use client";

import React, { useState, useEffect } from "react";
import { GlobalStateProvider, useGlobalState } from "../components/GlobalStateContext";
import { ModalProvider } from "../components/ModalContext";
import { createBrowserClient } from '@supabase/ssr';
import { usePathname } from 'next/navigation';
import { SplashScreen } from "../components/SplashScreen";
import { Header } from "../components/Header";
import { Footer } from "../components/Footer";
import dynamic from 'next/dynamic';
import { ViewType } from "./page";

// PWA Service Worker Registration
const registerServiceWorker = () => {
  if (
    typeof window !== 'undefined' && 
    typeof navigator !== 'undefined' && 
    'serviceWorker' in navigator && 
    window.location.hostname !== 'localhost'
  ) {
    // Defer service worker registration to ensure it only happens in the browser
    setTimeout(() => {
      window.addEventListener('load', function() {
        navigator.serviceWorker.register('/sw.js').then(
          function(registration) {
            console.log('ServiceWorker registration successful with scope: ', registration.scope);
          },
          function(err) {
            console.log('ServiceWorker registration failed: ', err);
          }
        );
      });
    }, 0);
  }
};

// Loading component for better UX during component loading
const LoadingComponent = ({ text = "Loading..." }) => (
  <div className="loading-component flex items-center justify-center h-full w-full">
    <div className="text-center p-4">
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
      <p className="text-gray-300">{text}</p>
    </div>
  </div>
);

// Dynamic imports with better loading state components
const Profile = dynamic(() => import("../components/Profile").then(mod => ({ default: mod.Profile })), {
  loading: () => <LoadingComponent text="Loading profile..." />,
  ssr: false
});

const Map = dynamic(() => import("../components/Map").then(mod => ({ default: mod.Map })), {
  loading: () => <LoadingComponent text="Loading map..." />,
  ssr: false
});

const ConfigureModal = dynamic(() => import("../components/ConfigureModal").then(mod => ({ default: mod.ConfigureModal })));

const ChatModal = dynamic(() => import("../components/ChatModal").then(mod => ({ default: mod.ChatModal })), {
  loading: () => <LoadingComponent text="Loading chat..." />
});

const NFCReader = dynamic(() => import("../components/NFCReader").then(mod => ({ default: mod.NFCReader })), {
  loading: () => <LoadingComponent text="Loading NFC reader..." />
});

const AddEntry = dynamic(() => import("../components/AddEntry").then(mod => ({ default: mod.AddEntry })), {
  loading: () => <LoadingComponent text="Loading entry form..." />
});

const LoobricateProfile = dynamic(() => import("../components/LoobricateProfile").then(mod => ({ default: mod.LoobricateProfile })), {
  loading: () => <LoadingComponent text="Loading profile..." />
});

const MemoryBank = dynamic(() => import("../components/MemoryBank").then(mod => ({ default: mod.MemoryBank })), {
  loading: () => <LoadingComponent text="Loading memory bank..." />
});

const EditEntry = dynamic(() => import("../components/AddEntry").then(mod => ({ default: mod.AddEntry })), {
  loading: () => <LoadingComponent text="Loading entry editor..." />
});

const CompanionSelection = dynamic(() => import("../components/CompanionSelection").then(mod => ({ default: mod.CompanionSelection })), {
  loading: () => <LoadingComponent text="Loading companions..." />
});

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [showSplash, setShowSplash] = useState(true);
  const [isMounted, setIsMounted] = useState(false);
  const [hideContent, setHideContent] = useState(true);
  const pathname = usePathname();
  
  // Define special routes that should bypass the splash screen
  const bypassSplashRoutes = [
    '/reset-password',
    '/admin',
    '/telegram-login'
  ];
  
  // Check if current path should bypass splash screen
  const shouldBypassSplash = () => {
    if (!pathname) return false;
    
    // Check if path starts with any of the bypass routes
    return bypassSplashRoutes.some(route => pathname.startsWith(route)) || 
           // Also check for token parameter in URL
           pathname.includes('token=');
  };
    
  const isAdminRoute = pathname?.startsWith('/admin') || false;

  // Initialize Supabase client
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    // Register service worker for PWA
    registerServiceWorker();
    
    setIsMounted(true);
    setViewportHeight();
    
    // Check localStorage for existing session
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
    
    // Immediately skip splash when on special routes
    if (shouldBypassSplash()) {
      setShowSplash(false);
      setHideContent(false);
    } else if (isLoggedIn) {
      // If already logged in but not on a bypass route, show splash briefly
      const timer = setTimeout(() => {
        handleSplashComplete();
      }, 500);
      return () => clearTimeout(timer);
    }
    
    window.addEventListener('resize', setViewportHeight);
    return () => window.removeEventListener('resize', setViewportHeight);
  }, [pathname]);

  const handleSplashComplete = () => {
    setShowSplash(false);
    setTimeout(() => setHideContent(false), 100);
    
    // Mark user as logged in
    if (typeof window !== 'undefined') {
      localStorage.setItem('isLoggedIn', 'true');
    }
  };

  function setViewportHeight() {
    if (typeof window !== 'undefined') {
      // Set viewport height for mobile browsers
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
    }
  }

  // Show nothing until client-side code is ready
  if (!isMounted) return null;

  return (
    <GlobalStateProvider>
      <ModalProvider>
        <div className="app-container min-h-screen flex flex-col">
          {/* Only display the splash screen if not on special routes and when it should be shown */}
          {!shouldBypassSplash() && showSplash && (
            <SplashScreen onComplete={handleSplashComplete} />
          )}
          
          {/* App content */}
          <div className={hideContent && !shouldBypassSplash() ? "hidden" : "flex-1 flex flex-col"}>
            <AppContent 
              children={children} 
              isAdminRoute={isAdminRoute}
              supabase={supabase}
            />
          </div>
        </div>
      </ModalProvider>
    </GlobalStateProvider>
  );
}

// Create a separate AppContent component that uses the global state
function AppContent({ 
  children, 
  isAdminRoute,
  supabase,
}: { 
  children: React.ReactNode;
  isAdminRoute: boolean;
  supabase: any;
}) {
  const { view, setView, activeLoobricate, setActiveLoobricate } = useGlobalState();
  const [configureOpen, setConfigureOpen] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const pathname = usePathname();

  // Check if this is a special route that shouldn't display the normal app layout
  const isSpecialRoute = 
    pathname?.startsWith('/reset-password') || 
    pathname?.startsWith('/telegram-login') ||
    isAdminRoute;

  useEffect(() => {
    checkIfMobile();
    window.addEventListener('resize', checkIfMobile);
    
    // Set body attribute for current view to help with mobile-specific styling
    if (typeof document !== 'undefined') {
      document.body.setAttribute('data-current-view', view);
    }
    
    return () => {
      window.removeEventListener('resize', checkIfMobile);
      if (typeof document !== 'undefined') {
        document.body.removeAttribute('data-current-view');
      }
    };
  }, [view]);
  
  const checkIfMobile = () => {
    if (typeof window !== 'undefined') {
      setIsMobile(window.innerWidth <= 768);
    }
  };

  // Return just the children for special routes without the app layout
  if (isSpecialRoute) {
    return <>{children}</>;
  }

  const handleToggleView = (
    newView: ViewType
  ) => {
    setView(newView);
    // Update body attribute for CSS targeting
    if (typeof document !== 'undefined') {
      document.body.setAttribute('data-current-view', newView);
    }
  };

  const navigateToLoobricate = (loobricate: any) => {
    setActiveLoobricate(loobricate);
    setView('LoobricateProfile');
  };

  const handleConfigureClick = () => setConfigureOpen(true);
  const handleCloseConfigure = () => setConfigureOpen(false);
  
  // Handle viewport height for mobile browsers
  function setViewportHeight() {
    if (typeof window !== 'undefined') {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
    }
  }

  useEffect(() => {
    setViewportHeight();
    window.addEventListener('resize', setViewportHeight);
    window.addEventListener('orientationchange', () => {
      // Short delay to ensure dimensions are updated
      setTimeout(setViewportHeight, 200);
    });
    
    return () => {
      window.removeEventListener('resize', setViewportHeight);
      window.removeEventListener('orientationchange', setViewportHeight);
    };
  }, []);
  
  const renderAppContent = () => {
    // Render appropriate content based on the current view
    switch (view) {
      case 'Profile':
        // Only render Profile when this view is explicitly selected
        return <Profile toggleView={handleToggleView} setActiveLoobricate={setActiveLoobricate} />;
      case 'Map':
        return <Map onShowLoobricate={navigateToLoobricate} />;
      case 'Chat':
        return <ChatModal isOpen={true} onClose={() => setView('Profile')} />;
      case 'NFCReader':
        return <NFCReader />;
      case 'AddEntry':
        return <AddEntry />;
      case 'LoobricateProfile':
        return activeLoobricate ? (
          <LoobricateProfile
            loobricate={activeLoobricate}
            onClose={() => setView('Profile')}
          />
        ) : (
          <div>No Loobricate selected</div>
        );
      case 'EditEntry':
        return <EditEntry isEditMode={true} />;
      case 'MemoryBank':
        return <MemoryBank onClose={() => setView('Profile')} />;
      default:
        // Show a simple welcome screen or placeholder instead of loading Profile
        return (
          <div className="flex items-center justify-center h-full">
            <div className="text-center p-6 max-w-md">
              <h1 className="text-2xl font-bold mb-4">Welcome to Loob</h1>
              <p className="mb-6 text-gray-400">Use the navigation below to explore the app</p>
              <div className="grid grid-cols-2 gap-4">
                <button 
                  onClick={() => setView('Profile')}
                  className="p-4 bg-gray-800 rounded-lg hover:bg-gray-700 transition-colors"
                >
                  <div className="text-xl mb-2">👤</div>
                  <div>Profile</div>
                </button>
                <button 
                  onClick={() => setView('Map')}
                  className="p-4 bg-gray-800 rounded-lg hover:bg-gray-700 transition-colors"
                >
                  <div className="text-xl mb-2">🗺️</div>
                  <div>Map</div>
                </button>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className={`flex flex-col w-full h-screen overflow-hidden bg-background-primary ${view === 'Chat' ? 'chat-view' : ''}`}>
      <Header 
        handleConfigureClick={handleConfigureClick}
        isMobile={isMobile}
      />
        
      <main className="flex-1 overflow-hidden relative">
        {renderAppContent()}
          
        {configureOpen && (
          <ConfigureModal
            isOpen={configureOpen}
            onClose={handleCloseConfigure}
          />
        )}
      </main>
        
      <Footer
        currentView={view}
        onViewChange={handleToggleView}
        isMobile={isMobile}
      />
    </div>
  );
} 