"use client";

import { useState, useEffect, useRef } from 'react';
import { ModalProvider } from './ModalContext';
import { Header } from './Header';
import { Footer } from './Footer';
import { ChatModal } from './ChatModal';
import dynamic from 'next/dynamic';
import { Profile } from './Profile';
import { ConfigureModal } from './ConfigureModal';
import { LoobricateProfile } from './LoobricateProfile';
import { NFCReader } from './NFCReader';
import { AddEntry } from './AddEntry';
import { MemoryBank } from './MemoryBank';
import { LoobraryView } from './LoobraryView';
import StarterCompanionPicker from './StarterCompanionPicker';
import { useGlobalState } from './GlobalStateContext';
import type { Companion } from './GlobalStateContext';

const CompanionMap = dynamic(() => import('./LoobCompanionMap'), {
  ssr: false,
  loading: () => (
    <div className="flex-1 w-full flex items-center justify-center text-sm opacity-70 p-8">Loading companion map…</div>
  ),
});

export type ViewType = "Chat" | "Map" | "Profile" | "NFCReader" | "AddEntry" | "LoobricateProfile" | "EditEntry" | "MemoryBank" | "Loobrary";

const ALLOWED_VIEWS: ViewType[] = [
  "Chat", "Map", "Profile", "NFCReader", "AddEntry",
  "LoobricateProfile", "EditEntry", "MemoryBank", "Loobrary",
];

/** A ?view= deep link (email, invite, unlock link) the person opened on purpose. */
function requestedViewFromUrl(): ViewType | null {
  try {
    const requested = new URLSearchParams(window.location.search).get('view');
    if (requested && ALLOWED_VIEWS.includes(requested as ViewType)) {
      return requested as ViewType;
    }
  } catch {
    /* ignore malformed URLs */
  }
  return null;
}

export const HomePage = () => {
  const {
    activeCompanion,
    hasChosenCompanion,
    setActiveCompanion,
    userId,
    pseudonym,
    isHydrated,
    view: sharedView,
    setView: setSharedView,
  } = useGlobalState();
  // null means "not decided yet": we wait for hydration and the ?view= deep link
  // before showing a screen, so a returning person never blinks onto the wrong one.
  const [view, setView] = useState<ViewType | null>(null);
  const deepLinkRef = useRef<ViewType | null>(null);
  const lastSharedViewRef = useRef<ViewType>(sharedView);
  const [configureOpen, setConfigureOpen] = useState(false);
  const [activeLoobricate, setActiveLoobricate] = useState<any>(null);
  const [addEntryLoobricateId, setAddEntryLoobricateId] = useState<string>("");
  const [isMobile, setIsMobile] = useState(false);

  // Check if we're on mobile when component mounts and when window resizes
  useEffect(() => {
    const checkIfMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    // Initial check
    checkIfMobile();
    
    // Add event listener for window resize
    window.addEventListener('resize', checkIfMobile);
    
    // Cleanup
    return () => window.removeEventListener('resize', checkIfMobile);
  }, []);
  
  // Apply mobile view class to body when in mobile mode
  useEffect(() => {
    if (isMobile) {
      document.body.classList.add('mobile-view');
    } else {
      document.body.classList.remove('mobile-view');
    }
    
    return () => {
      document.body.classList.remove('mobile-view');
    };
  }, [isMobile]);

  const handleToggleView = (newView: ViewType) => {
    setView(newView);
    lastSharedViewRef.current = newView;
    setSharedView(newView);
  };

  // Keep the shell in step when another component changes the shared view
  // (CompanionManager asks for the Map, for example).
  useEffect(() => {
    if (sharedView && sharedView !== lastSharedViewRef.current) {
      lastSharedViewRef.current = sharedView;
      setView(sharedView);
    }
  }, [sharedView]);

  // Allow child views to ask the shell for a view change (e.g. "Back to Loob" from the
  // Add page's sign-in modal) without threading callbacks through every component.
  useEffect(() => {
    const onNavigate = (event: Event) => {
      const requested = (event as CustomEvent<string>).detail;
      if (ALLOWED_VIEWS.includes(requested as ViewType)) {
        const next = requested as ViewType;
        lastSharedViewRef.current = next;
        setSharedView(next);
        setView(next);
      }
    };
    window.addEventListener('loob:navigate', onNavigate);
    return () => window.removeEventListener('loob:navigate', onNavigate);
  }, []);

  // Pick the opening screen once hydration is done:
  // - a ?view= deep link (email, invite, unlock link) wins and is never overridden;
  // - otherwise everyone lands on the Map (new people see the picker over it, and
  //   choosing the first companion keeps them there; returning people start there).
  useEffect(() => {
    if (view !== null) return;
    const requested = requestedViewFromUrl();
    if (requested) {
      deepLinkRef.current = requested;
      lastSharedViewRef.current = requested;
      setSharedView(requested);
      setView(requested);
      return;
    }
    if (isHydrated) {
      lastSharedViewRef.current = "Map";
      setSharedView("Map");
      setView("Map");
    }
  }, [isHydrated, view, setSharedView]);

  // Add a function to navigate to the LoobricateProfile view with a specific loobricate
  const navigateToLoobricate = (loobricate: any) => {
    setActiveLoobricate(loobricate);
    setView("LoobricateProfile");
  };

  const handleConfigureClick = () => setConfigureOpen(true);
  const handleCloseConfigure = () => setConfigureOpen(false);

  // Set the viewport height function for mobile devices
  useEffect(() => {
    function setViewportHeight() {
      requestAnimationFrame(() => {
        const vh = window.innerHeight * 0.01;
        document.documentElement.style.setProperty('--vh', `${vh}px`);
        
        // Don't disable scrolling or interactions for any view
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
        document.body.style.position = '';
        document.body.style.width = '';
        document.body.style.height = '';
      });
    }
    
    setViewportHeight();
    window.addEventListener('resize', setViewportHeight);
    window.addEventListener('orientationchange', setViewportHeight);
    
    return () => {
      window.removeEventListener('resize', setViewportHeight);
      window.removeEventListener('orientationchange', setViewportHeight);
    };
  }, [view]);

  // Set data attribute for the current view
  useEffect(() => {
    if (view) document.body.setAttribute('data-current-view', view);
  }, [view]);

  // A new person (guest or account holder) makes the first bond exactly once.
  // Everything else on the roster stays wild until unlocked on the Map.
  const needsFirstBond = isHydrated && !hasChosenCompanion && !activeCompanion;

  // Nothing is shown until we know who is here and which screen to open, so nobody
  // sees the picker again or the wrong companion while state is still loading.
  if (!isHydrated || view === null) {
    return (
      <ModalProvider>
        <div
          className="app-container flex flex-col min-h-screen items-center justify-center"
          data-testid="loob-loading"
          role="status"
          aria-live="polite"
        >
          <p className="text-sm opacity-70 p-8">Loading Loob…</p>
        </div>
      </ModalProvider>
    );
  }

  return (
    <ModalProvider>
      {needsFirstBond ? (
        <StarterCompanionPicker
          isOpen={true}
          dismissible={false}
          onClose={() => {}}
          onSelect={async (companion) => {
            await setActiveCompanion(companion as unknown as Companion);
          }}
          onEnter={() => {
            // Land on the Map after the first bond, unless they opened a specific
            // screen on purpose (?view= deep link) — never yank them off it.
            if (!deepLinkRef.current) setView("Map");
          }}
        />
      ) : null}
      <div className="app-container flex flex-col min-h-screen h-screen-dynamic overflow-hidden">
        <Header 
          toggleView={handleToggleView} 
          activeView={view} 
          onConfigureClick={handleConfigureClick}
        />
        <main className="app-content flex-grow flex flex-col items-center overflow-x-hidden">
          {view === "Profile" && (
            <Profile 
              toggleView={handleToggleView}
              setActiveLoobricate={setActiveLoobricate}
            />
          )}
          {view === "Map" && (
            <div className="relative w-full flex-1 min-h-0">
              <CompanionMap />
            </div>
          )}
          {view === "Chat" && <ChatModal />}
          {view === "NFCReader" && <NFCReader />}
          {view === "AddEntry" && <AddEntry initialLoobricateId={addEntryLoobricateId} />}
          {view === "LoobricateProfile" && (
            <LoobricateProfile 
              loobricate={activeLoobricate}
              onClose={() => setView("Profile")}
              isAdmin={Boolean(
                activeLoobricate &&
                (activeLoobricate.role === 'admin' ||
                  (userId && activeLoobricate.admins?.includes(userId)) ||
                  (pseudonym && activeLoobricate.admins?.includes(pseudonym)))
              )}
              onUpdate={(updated) => setActiveLoobricate((prev: any) => ({ ...prev, ...updated }))}
              onAddNew={() => {
                setAddEntryLoobricateId(activeLoobricate?.id || activeLoobricate?._id || "");
                setView("AddEntry");
              }}
            />
          )}
          {view === "EditEntry" && <AddEntry />}
          {view === "Loobrary" && <LoobraryView />}
          {view === "MemoryBank" && (
            <MemoryBank 
              onClose={() => setView("Profile")}
            />
          )}
          {configureOpen && (
            <ConfigureModal 
              isOpen={configureOpen}
              onClose={handleCloseConfigure} 
            />
          )}
        </main>
        <Footer />
      </div>
    </ModalProvider>
  );
}; 