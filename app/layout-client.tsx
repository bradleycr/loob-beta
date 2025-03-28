"use client";

import React, { useState, useEffect } from "react";
import { GlobalStateProvider, useGlobalState } from "../components/GlobalStateContext";
import { ModalProvider } from "../components/ModalContext";
import { createBrowserClient } from '@supabase/ssr';
import { usePathname } from 'next/navigation';
import { LoginScreen } from "../components/LoginScreen";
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

// Loading component for dynamic imports
const LoadingComponent = ({ message }: { message: string }) => (
  <div className="loading-component flex items-center justify-center h-full w-full">
    <div className="text-center p-4">
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
      <p className="text-gray-300">{message}</p>
    </div>
  </div>
);

// Dynamic imports with loading states
const Profile = dynamic(() => import("../components/Profile").then(mod => ({ default: mod.Profile })), {
  ssr: false,
  loading: () => <LoadingComponent message="Loading profile..." />
});

const Map = dynamic(() => import("../components/Map").then(mod => ({ default: mod.Map })), {
  ssr: false,
  loading: () => <LoadingComponent message="Loading map..." />
});

const ConfigureModal = dynamic(() => import("../components/ConfigureModal").then(mod => ({ default: mod.ConfigureModal })), {
  ssr: false
});

const ChatModal = dynamic(() => import("../components/ChatModal").then(mod => ({ default: mod.ChatModal })), {
  ssr: false,
  loading: () => <LoadingComponent message="Loading chat..." />
});

const NFCReader = dynamic(() => import("../components/NFCReader").then(mod => ({ default: mod.NFCReader })), {
  ssr: false,
  loading: () => <LoadingComponent message="Loading NFC reader..." />
});

const AddEntry = dynamic(() => import("../components/AddEntry").then(mod => ({ default: mod.AddEntry })), {
  ssr: false,
  loading: () => <LoadingComponent message="Loading entry form..." />
});

const LoobricateProfile = dynamic(() => import("../components/LoobricateProfile").then(mod => ({ default: mod.LoobricateProfile })), {
  ssr: false,
  loading: () => <LoadingComponent message="Loading profile..." />
});

const MemoryBank = dynamic(() => import("../components/MemoryBank").then(mod => ({ default: mod.MemoryBank })), {
  ssr: false,
  loading: () => <LoadingComponent message="Loading memory bank..." />
});

const EditEntry = dynamic(() => import("../components/AddEntry").then(mod => ({ default: mod.AddEntry })), {
  ssr: false,
  loading: () => <LoadingComponent message="Loading entry editor..." />
});

const CompanionSelection = dynamic(() => import("../components/CompanionSelection").then(mod => ({ default: mod.CompanionSelection })), {
  ssr: false,
  loading: () => <LoadingComponent message="Loading companions..." />
});

// Root client layout component
export default function ClientLayout({
  children,
}: {
  children: React.ReactNode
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
    
    // Handle different cases with conditional logic inside the useEffect
    if (shouldBypassSplash()) {
      setShowSplash(false);
      setHideContent(false);
    } else if (isLoggedIn) {
      // If already logged in, show splash briefly then hide it
      const timer = setTimeout(() => {
        handleSplashComplete();
      }, 500);
      return () => clearTimeout(timer);
    }
    
    // Always set up resize event listener
    window.addEventListener('resize', setViewportHeight);
    return () => window.removeEventListener('resize', setViewportHeight);
  }, [pathname]);

  const handleSplashComplete = () => {
    setShowSplash(false);
    setTimeout(() => setHideContent(false), 100);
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
        <main className="app-container">
          {/* Only display the splash screen if not on special routes and when it should be shown */}
          {!shouldBypassSplash() && showSplash && (
            <LoginScreen onComplete={handleSplashComplete} />
          )}
          
          {/* App content */}
          <div className={hideContent && !shouldBypassSplash() ? "hidden" : ""}>
            <AppContent 
              isAdminRoute={isAdminRoute}
              supabase={supabase}
            >
              {children}
            </AppContent>
          </div>
        </main>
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

  // Handle viewport height for mobile browsers
  function setViewportHeight() {
    if (typeof window !== 'undefined') {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
    }
  }
  
  const checkIfMobile = () => {
    if (typeof window !== 'undefined') {
      setIsMobile(window.innerWidth <= 768);
    }
  };

  // Place all hooks before any conditional returns
  useEffect(() => {
    checkIfMobile();
    window.addEventListener('resize', checkIfMobile);
    
    return () => {
      window.removeEventListener('resize', checkIfMobile);
    };
  }, []);
  
  useEffect(() => {
    setViewportHeight();
    window.addEventListener('resize', setViewportHeight);
    window.addEventListener('orientationchange', setViewportHeight);
    
    return () => {
      window.removeEventListener('resize', setViewportHeight);
      window.removeEventListener('orientationchange', setViewportHeight);
    };
  }, []);

  // Return just the children for special routes without the app layout
  if (isSpecialRoute) {
    return <>{children}</>;
  }

  const handleToggleView = (newView: ViewType) => {
    setView(newView);
  };

  const navigateToLoobricate = (loobricate: any) => {
    setActiveLoobricate(loobricate);
    setView('LoobricateProfile');
  };

  const handleConfigureClick = () => setConfigureOpen(true);
  const handleCloseConfigure = () => setConfigureOpen(false);
  
  // Customize component rendering based on required props
  const renderComponent = () => {
    switch (view) {
      case 'Profile':
        return <Profile toggleView={handleToggleView} setActiveLoobricate={setActiveLoobricate} />;
      case 'Map':
        return <Map onShowLoobricate={navigateToLoobricate} />;
      case 'Chat':
        return <ChatModal />;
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
        return <AddEntry />;
      case 'MemoryBank':
        return <MemoryBank onClose={() => setView('Profile')} />;
      default:
        return <Profile toggleView={handleToggleView} setActiveLoobricate={setActiveLoobricate} />;
    }
  };

  return (
    <div className="flex flex-col w-full h-screen overflow-hidden bg-background-primary">
      <Header 
        activeView={view}
        onConfigureClick={handleConfigureClick} 
      />
      
      <main className="flex-1 overflow-hidden relative">
        {renderComponent()}
        
        {configureOpen && (
          <ConfigureModal
            isOpen={configureOpen}
            onClose={handleCloseConfigure}
          />
        )}
      </main>
      
      <Footer />
    </div>
  );
} 