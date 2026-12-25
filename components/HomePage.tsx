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
import { LOOB_OPEN_EVENT, parseLoobHref, type LoobOpenTarget } from '@/lib/deepLinks';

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

/** Each main view has its own URL so Back, Forward and reload work. */
const VIEW_PATHS: Partial<Record<ViewType, string>> = {
  Map: '/',
  Chat: '/chat',
  Profile: '/profile',
  AddEntry: '/add',
  Loobrary: '/loobrary',
  NFCReader: '/scan',
  MemoryBank: '/memory',
  EditEntry: '/edit',
};

function viewFromPath(pathname: string): ViewType | null {
  for (const key of Object.keys(VIEW_PATHS) as ViewType[]) {
    if (VIEW_PATHS[key] === pathname) return key;
  }
  return null;
}

function urlForView(nextView: ViewType, loobricate?: any): string {
  if (nextView === 'LoobricateProfile') {
    const id = loobricate?.id || loobricate?._id;
    return id ? `/?view=LoobricateProfile&loobricate=${encodeURIComponent(String(id))}` : '/';
  }
  return VIEW_PATHS[nextView] || '/';
}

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
  const skipNextPushRef = useRef(true);
  const lastSharedViewRef = useRef<ViewType>(sharedView);
  const [configureOpen, setConfigureOpen] = useState(false);
  const [activeLoobricate, setActiveLoobricate] = useState<any>(null);
  const [addEntryLoobricateId, setAddEntryLoobricateId] = useState<string>("");
  const [isMobile, setIsMobile] = useState(false);
  // One-tap targets from companion chat links: a map place to focus, a listing to show.
  const [focusPlace, setFocusPlace] = useState<{ id: string; nonce: number } | null>(null);
  const [focusResource, setFocusResource] = useState<{ id: string; nonce: number } | null>(null);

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

  // Add a function to navigate to the LoobricateProfile view with a specific loobricate
  const navigateToLoobricate = (loobricate: any) => {
    setActiveLoobricate(loobricate);
    setView("LoobricateProfile");
  };

  // Open a Loobricate straight from its id (companion chat link). If it cannot
  // be opened, the Loobrary still lets the person find it themselves.
  const openLoobricateById = async (id: string) => {
    try {
      const res = await fetch(`/api/loobricates/${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Loobricate unavailable");
      const doc = await res.json();
      const record = doc && doc.name ? doc : doc?.loobricate;
      if (!record || !record.name) throw new Error("Loobricate unavailable");
      navigateToLoobricate({ ...record, id: record.id || record._id || id });
      return;
    } catch {
      /* fall through */
    }
    handleToggleView("Loobrary");
  };

  // One-tap open for companion chat links and ?view= deep links.
  const openLoobTarget = (target: LoobOpenTarget) => {
    if (target.kind === "loobricate") {
      void openLoobricateById(target.id);
      return;
    }
    if (target.kind === "resource") {
      setFocusResource({ id: target.id, nonce: Date.now() });
      handleToggleView("Loobrary");
      return;
    }
    setFocusPlace({ id: target.id, nonce: Date.now() });
    handleToggleView("Map");
  };
  const openLoobTargetRef = useRef(openLoobTarget);
  openLoobTargetRef.current = openLoobTarget;

  // Companion chat answers link into the app; open them without a page reload.
  useEffect(() => {
    const onOpen = (event: Event) => {
      const target = (event as CustomEvent<LoobOpenTarget>).detail;
      if (!target || !target.id) return;
      openLoobTargetRef.current(target);
    };
    window.addEventListener(LOOB_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(LOOB_OPEN_EVENT, onOpen);
  }, []);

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
    const target = parseLoobHref(
      typeof window !== "undefined"
        ? window.location.pathname + window.location.search
        : null
    );
    if (target) {
      // Links such as ?view=LoobricateProfile&loobricate=ID or ?view=Map&place=ID
      // open the real record. Start on the Map while a Loobricate loads (or the
      // Loobrary for a listing) so the screen is never blank.
      const opening: ViewType = target.kind === "resource" ? "Loobrary" : "Map";
      deepLinkRef.current = opening;
      lastSharedViewRef.current = opening;
      setSharedView(opening);
      setView(opening);
      if (target.kind === "loobricate") void openLoobricateById(target.id);
      else if (target.kind === "resource") setFocusResource({ id: target.id, nonce: Date.now() });
      else setFocusPlace({ id: target.id, nonce: Date.now() });
      return;
    }
    const requested = requestedViewFromUrl();
    if (requested) {
      deepLinkRef.current = requested;
      lastSharedViewRef.current = requested;
      setSharedView(requested);
      setView(requested);
      return;
    }
    const pathView = viewFromPath(window.location.pathname);
    if (pathView && pathView !== 'Map') {
      lastSharedViewRef.current = pathView;
      setSharedView(pathView);
      setView(pathView);
      return;
    }
    if (isHydrated) {
      lastSharedViewRef.current = "Map";
      setSharedView("Map");
      setView("Map");
    }
  }, [isHydrated, view, setSharedView]);

  // Keep the address bar in step with the current view. A ?view= deep link keeps
  // its URL while a Loobricate loads; every other change pushes a history entry.
  useEffect(() => {
    if (!view || typeof window === 'undefined') return;
    const target = urlForView(view, activeLoobricate);
    const current = window.location.pathname + window.location.search;
    if (current === target) {
      skipNextPushRef.current = false;
      return;
    }
    if (current.includes('view=LoobricateProfile') && view === 'Map') return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      window.history.replaceState({ loobView: view }, '', target);
    } else {
      window.history.pushState({ loobView: view }, '', target);
    }
  }, [view, activeLoobricate]);

  // Back and Forward move between views using the URL.
  useEffect(() => {
    const onPop = () => {
      skipNextPushRef.current = true;
      const href = window.location.pathname + window.location.search;
      const target = parseLoobHref(href);
      if (target) {
        openLoobTargetRef.current(target);
        return;
      }
      const requested = requestedViewFromUrl();
      if (requested) {
        lastSharedViewRef.current = requested;
        setSharedView(requested);
        setView(requested);
        return;
      }
      const pathView = viewFromPath(window.location.pathname) || 'Map';
      lastSharedViewRef.current = pathView;
      setSharedView(pathView);
      setView(pathView);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [setSharedView]);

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
              <CompanionMap focusPlace={focusPlace} />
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
                  (userId && activeLoobricate.admins?.includes(userId)))
              )}
              onUpdate={(updated) => setActiveLoobricate((prev: any) => ({ ...prev, ...updated }))}
              onAddNew={() => {
                setAddEntryLoobricateId(activeLoobricate?.id || activeLoobricate?._id || "");
                setView("AddEntry");
              }}
            />
          )}
          {view === "EditEntry" && <AddEntry />}
          {view === "Loobrary" && <LoobraryView focusResource={focusResource} />}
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