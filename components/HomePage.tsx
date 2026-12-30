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
import WhileYouWereAway from './WhileYouWereAway';
import HostEventModal from './HostEvent';
import type { EventDraft } from '@/lib/eventDraft';
import { getCompanionById } from '@/lib/companions';
import { useGlobalState } from './GlobalStateContext';
import type { Companion } from './GlobalStateContext';
import { LOOB_OPEN_EVENT, parseLoobHref, type LoobOpenTarget } from '@/lib/deepLinks';
import {
  ALLOWED_VIEWS,
  pathOpensView,
  urlForMapPlace,
  urlForView,
  viewFromPath,
  type ViewType,
} from '@/lib/viewPaths';

const CompanionMap = dynamic(() => import('./LoobCompanionMap'), {
  ssr: false,
  loading: () => (
    <div className="flex-1 w-full flex items-center justify-center text-sm opacity-70 p-8">Loading companion map…</div>
  ),
});

export type { ViewType };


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

export const HomePage = ({ openSettings = false }: { openSettings?: boolean } = {}) => {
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
  const [addEntryLoobricateName, setAddEntryLoobricateName] = useState<string>("");
  const [isMobile, setIsMobile] = useState(false);
  // One-tap targets from companion chat links: a map place to focus, a listing to show.
  const [focusPlace, setFocusPlace] = useState<{ id: string; nonce: number } | null>(null);
  const [focusResource, setFocusResource] = useState<{ id: string; nonce: number } | null>(null);
  // The place chosen on the map. It lives in the address bar (/map?place=ID) so
  // a reload or a shared link opens the same place.
  const [mapPlaceId, setMapPlaceId] = useState<string | null>(null);
  // A place whose record is being fetched from its own address (/place/ID).
  // While it loads the Map stays on screen and the address bar is left alone.
  const [pendingPlaceId, setPendingPlaceId] = useState<string | null>(null);
  // Chat can hand an event draft over ("edit in the form"): the host modal
  // opens pre-filled with what the person said.
  const [hostEventDraft, setHostEventDraft] = useState<EventDraft | null>(null);
  const hostCompanionId =
    typeof activeCompanion === 'string' ? activeCompanion : (activeCompanion as any)?.id || null;
  const hostCompanionName = hostCompanionId ? getCompanionById(hostCompanionId)?.name : undefined;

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

  // Leave to the map carries the place along: the map that comes back is the
  // same place (card selected, address /map?place=ID), not a fresh empty map.
  const handleToggleView = (newView: ViewType, placeId?: string | null) => {
    const nextPlace =
      newView === "Map" || newView === "LoobricateProfile"
        ? placeId !== undefined
          ? placeId
          : mapPlaceId
        : null;
    setMapPlaceId(nextPlace);
    if (newView === "Map" && nextPlace) {
      setFocusPlace({ id: nextPlace, nonce: Date.now() });
    }
    setView(newView);
    lastSharedViewRef.current = newView;
    setSharedView(newView);
  };

  // Every entry point (map card, chat link, Loobrary, /place/ID) lands on the
  // same page: the main-view LoobricateProfile at /place/ID. Showing on the map
  // and leaving the page keep this place selected.
  const navigateToLoobricate = (loobricate: any) => {
    setActiveLoobricate(loobricate);
    setView("LoobricateProfile");
  };

  // Open a place page straight from its id. If it cannot be opened, the
  // Loobrary still lets the person find it themselves.
  const openLoobricateById = async (id: string) => {
    setPendingPlaceId(id);
    try {
      const res = await fetch(`/api/loobricates/${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Loobricate unavailable");
      const doc = await res.json();
      const record = doc && doc.name ? doc : doc?.loobricate;
      if (!record || !record.name) throw new Error("Loobricate unavailable");
      const placeId = String(record.id || record._id || id);
      setPendingPlaceId(null);
      setMapPlaceId(placeId);
      setFocusPlace({ id: placeId, nonce: Date.now() });
      navigateToLoobricate({ ...record, id: placeId });
      return;
    } catch {
      /* fall through */
    }
    setPendingPlaceId(null);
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
    setMapPlaceId(target.id);
    setFocusPlace({ id: target.id, nonce: Date.now() });
    handleToggleView("Map", target.id);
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

  // A chat event draft opens the host modal pre-filled.
  useEffect(() => {
    const onPrefill = (event: Event) => {
      const draft = (event as CustomEvent<EventDraft>).detail;
      if (draft && typeof draft.name === 'string' && draft.name.trim()) {
        setHostEventDraft(draft);
      }
    };
    window.addEventListener('loob:host-event-prefill', onPrefill);
    return () => window.removeEventListener('loob:host-event-prefill', onPrefill);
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
      else {
        setMapPlaceId(target.id);
        setFocusPlace({ id: target.id, nonce: Date.now() });
      }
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

  // Keep the address bar in step with the current view. The place page's own
  // address is /place/ID. While a place is still loading from its address the
  // address bar is left alone, so a reload on /place/ID never bounces through
  // the home path.
  useEffect(() => {
    if (!view || typeof window === 'undefined') return;
    if (pendingPlaceId) return;
    const target =
      view === 'Map' && mapPlaceId ? urlForMapPlace(mapPlaceId) : urlForView(view, activeLoobricate);
    const current = window.location.pathname + window.location.search;
    if (current === target) {
      skipNextPushRef.current = false;
      return;
    }
    // The Loobrary tabs write their own ?tab= into the address bar (Spaces is
    // linked as /loobrary?tab=spaces). On /loobrary the tab list owns the
    // query, so leave the address alone instead of rewriting it to /loobrary.
    if (view === 'Loobrary' && window.location.pathname === '/loobrary') {
      skipNextPushRef.current = false;
      return;
    }
    // /map opens the Map and keeps its own address in the bar, the way /chat
    // and /profile keep theirs.
    // A chosen place always gets its own /map?place=ID address, even from the
    // bare home address, so a reload or a shared link reopens that place.
    if (
      window.location.pathname === current &&
      pathOpensView(window.location.pathname, view) &&
      !(view === 'Map' && mapPlaceId)
    ) {
      skipNextPushRef.current = false;
      return;
    }
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      window.history.replaceState({ loobView: view }, '', target);
    } else {
      window.history.pushState({ loobView: view }, '', target);
    }
  }, [view, activeLoobricate, mapPlaceId, pendingPlaceId]);

  // Back and Forward move between views using the URL.
  useEffect(() => {
    const onPop = () => {
      skipNextPushRef.current = true;
      const href = window.location.pathname + window.location.search;
      const target = parseLoobHref(href);
      if (target) {
        if (target.kind !== 'map') setMapPlaceId(null);
        openLoobTargetRef.current(target);
        return;
      }
      setMapPlaceId(null);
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

  // "Show on the map" from a place page: the map addresses that place too.
  const showPlaceOnMap = (id: string) => {
    setMapPlaceId(id);
    setFocusPlace({ id, nonce: Date.now() });
    handleToggleView("Map", id);
  };

  // A place card on the map opens the same page as every other entry point.
  // The map stays on screen for the moment the record takes to load.
  const openPlaceFromMap = (id: string) => {
    void openLoobricateById(id);
  };

  // Row 10: tapping a place on the map chooses it. The map keeps that choice in
  // its own state and belongs to another card, so follow its landmark taps from
  // here to keep the address bar (/map?place=ID) in step with the choice.
  useEffect(() => {
    if (view !== 'Map') return;
    const onMapClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const landmark = target?.closest?.('[data-loobricate-id]') as HTMLElement | null;
      const id = landmark?.getAttribute('data-loobricate-id');
      if (id) setMapPlaceId(id);
    };
    document.addEventListener('click', onMapClick);
    return () => document.removeEventListener('click', onMapClick);
  }, [view]);

  const handleConfigureClick = () => setConfigureOpen(true);
  const handleCloseConfigure = () => setConfigureOpen(false);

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
          className="app-container app-container--centered"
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
      <div className="app-container">
        <Header 
          toggleView={handleToggleView} 
          activeView={view} 
          onConfigureClick={handleConfigureClick}
          openSettings={openSettings}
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
              <CompanionMap focusPlace={focusPlace} onOpenPlace={openPlaceFromMap} />
            </div>
          )}
          {view === "Chat" && <ChatModal />}
          {view === "NFCReader" && <NFCReader />}
          {view === "AddEntry" && (
            <AddEntry
              initialLoobricateId={addEntryLoobricateId}
              initialLoobricateName={addEntryLoobricateName}
            />
          )}
          {view === "LoobricateProfile" && activeLoobricate && (
            <LoobricateProfile 
              loobricate={activeLoobricate}
              onClose={() => handleToggleView("Map")}
              isMainView
              isAdmin={Boolean(
                activeLoobricate &&
                (activeLoobricate.role === 'admin' ||
                  (userId && activeLoobricate.admins?.includes(userId)))
              )}
              onUpdate={(updated) => setActiveLoobricate((prev: any) => ({ ...prev, ...updated }))}
              onShowOnMap={showPlaceOnMap}
              onAddToShelf={() => {
                setAddEntryLoobricateId(activeLoobricate?.id || activeLoobricate?._id || "");
                setAddEntryLoobricateName(activeLoobricate?.name || "");
                setView("AddEntry");
              }}
            />
          )}
          {view === "LoobricateProfile" && !activeLoobricate && (
            <div className="p-8 text-sm opacity-70" role="status">
              Opening place…
            </div>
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
        <HostEventModal
          open={Boolean(hostEventDraft)}
          onClose={() => setHostEventDraft(null)}
          companionName={hostCompanionName}
          ownerId={userId || undefined}
          displayName={pseudonym || undefined}
          companionId={hostCompanionId || undefined}
          initialName={hostEventDraft?.name}
          initialNeedIds={hostEventDraft?.needIds}
          initialCustomNeeds={hostEventDraft?.customNeeds}
        />
        <WhileYouWereAway
          onNavigate={(next) =>
            window.dispatchEvent(new CustomEvent('loob:navigate', { detail: next }))
          }
        />
        <Footer />
      </div>
    </ModalProvider>
  );
}; 