"use client";

import React, { useState, useEffect } from "react";
import { useGlobalState } from '../components/GlobalStateContext';
import { ModalProvider, useModal } from '../components/ModalContext';
import dynamic from 'next/dynamic';

// Loading component for better UX
const LoadingComponent = ({ name }: { name: string }) => (
  <div className="w-full h-full flex items-center justify-center">
    <div className="text-center p-4 bg-opacity-80 rounded-lg bg-background-secondary">
      <div className="animate-pulse mb-2">
        <div className="h-2 w-20 bg-accent-primary rounded mx-auto mb-1"></div>
        <div className="h-2 w-16 bg-accent-primary rounded mx-auto"></div>
      </div>
      <p className="text-sm text-text-secondary">Loading {name}...</p>
    </div>
  </div>
);

// Dynamically import components with appropriate loading states
const Profile = dynamic(() => import('../components/Profile').then(mod => ({ default: mod.Profile })), {
  ssr: false,
  loading: () => <LoadingComponent name="Profile" />
});

const BurningManToggle = dynamic(() => import('../components/BurningManToggle').then(mod => ({ default: mod.BurningManToggle })), {
  ssr: false,
  loading: () => <LoadingComponent name="Map" />
});

const Chat = dynamic(() => import('../components/Chat').then(mod => ({ default: mod.Chat })), {
  ssr: false,
  loading: () => <LoadingComponent name="Chat" />
});

const NFCReader = dynamic(() => import('../components/NFCReader').then(mod => ({ default: mod.NFCReader })), {
  ssr: false,
  loading: () => <LoadingComponent name="NFC Reader" />
});

const AddEntry = dynamic(() => import('../components/AddEntry').then(mod => ({ default: mod.AddEntry })), {
  ssr: false,
  loading: () => <LoadingComponent name="Entry Form" />
});

const LoobricateProfile = dynamic(() => import('../components/LoobricateProfile').then(mod => ({ default: mod.LoobricateProfile })), {
  ssr: false,
  loading: () => <LoadingComponent name="Loobricate Profile" />
});

const MemoryBank = dynamic(() => import('../components/MemoryBank').then(mod => ({ default: mod.MemoryBank })), {
  ssr: false,
  loading: () => <LoadingComponent name="Memory Bank" />
});

const CompanionSelection = dynamic(() => import('../components/CompanionSelection').then(mod => ({ default: mod.CompanionSelection })), {
  ssr: false,
  loading: () => <LoadingComponent name="Companion Selection" />
});

const Navigation = dynamic(() => import('../components/Navigation').then(mod => ({ default: mod.Navigation })), {
  ssr: false,
  loading: () => <div className="h-16 bg-background-secondary animate-pulse"></div>
});

const VenueProfile = dynamic(() => import('../components/VenueProfile').then(mod => ({ default: mod.VenueProfile })), {
  ssr: false,
  loading: () => <LoadingComponent name="Venue Profile" />
});

export type ViewType = 'Profile' | 'Map' | 'Chat' | 'NFCReader' | 'AddEntry' | 'LoobricateProfile' | 'EditEntry' | 'MemoryBank';

const PageContent = () => {
  const [mounted, setMounted] = useState(false);
  const { 
    hasChosenCompanion, 
    setUserState, 
    view, 
    setView, 
    activeLoobricate, 
    setActiveLoobricate,
    activeCompanion,
    isAnonymous
  } = useGlobalState();
  
  const { activeOffering, setActiveOffering, isOfferingModalOpen, setIsOfferingModalOpen } = useModal();
  const [showCompanionSelection, setShowCompanionSelection] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted) {
      if (activeOffering && !activeOffering.createdAt) {
        setActiveOffering({
          ...activeOffering,
          createdAt: new Date().toISOString(),
          images: activeOffering.images || []
        });
      }

      const shouldShowSelection = !isAnonymous && !hasChosenCompanion && !activeCompanion;
      setShowCompanionSelection(shouldShowSelection);
    }
  }, [mounted, activeOffering, setActiveOffering, isAnonymous, hasChosenCompanion, activeCompanion]);

  const handleCompanionSelect = (servitor: any) => {
    setUserState({ 
      activeCompanion: servitor,
      hasChosenCompanion: true 
    });
    setShowCompanionSelection(false);
  };

  // Handle navigation to loobricate profile
  const navigateToLoobricate = (loobricate: any) => {
    console.log('Navigating to loobricate profile:', loobricate.name);
    setActiveLoobricate({
      ...loobricate,
      dataType: 'loobricate',
      type: (loobricate.type || 'community') as 'community' | 'venue' | 'gear' | 'talent',
      description: loobricate.description || '',
      address: loobricate.addressLine1 ? 
        `${loobricate.addressLine1}, ${loobricate.city || 'Berlin'}` : '',
      adminUsername: loobricate.adminUsername || '',
      tags: loobricate.tags || [],
      members: loobricate.members || [],
      admins: loobricate.admins || []
    });
    setView('LoobricateProfile');
  };

  // If not mounted yet, don't render anything (prevents hydration issues)
  if (!mounted) {
    return null;
  }

  const renderView = () => {
    // Determine if the current view should have scrolling enabled
    const needsScrolling = ['Profile', 'AddEntry', 'LoobricateProfile'].includes(view);
    const scrollClass = needsScrolling ? 'scroll-enabled' : 'no-scroll';
    
    switch (view) {
      case 'Profile':
        return (
          <div className="profile-container scroll-enabled">
            <Profile toggleView={setView} setActiveLoobricate={setActiveLoobricate} />
          </div>
        );
      case 'Map':
        // Use BurningManToggle instead of Map
        return (
          <div className="map-container">
            <BurningManToggle onShowLoobricate={navigateToLoobricate} />
          </div>
        );
      case 'Chat':
        return (
          <div className="chat-container no-scroll">
            <Chat />
          </div>
        );
      case 'NFCReader':
        return (
          <div className="nfc-reader-container">
            <NFCReader />
          </div>
        );
      case 'AddEntry':
        return (
          <div className="add-entry-container scroll-enabled">
            <AddEntry />
          </div>
        );
      case 'LoobricateProfile':
        return activeLoobricate ? (
          <div className="loobricate-profile-container scroll-enabled">
            <LoobricateProfile
              loobricate={activeLoobricate}
              onClose={() => {
                setActiveLoobricate(null);
                setView('Profile');
              }}
              onUpdate={(updatedLoobricate) => {
                setActiveLoobricate({
                  ...updatedLoobricate,
                  dataType: 'loobricate',
                  type: (updatedLoobricate.type || 'community') as 'community' | 'venue' | 'gear' | 'talent',
                  description: updatedLoobricate.description || '',
                  address: updatedLoobricate.addressLine1 ? 
                    `${updatedLoobricate.addressLine1}, ${updatedLoobricate.city || 'Berlin'}` : '',
                  adminUsername: updatedLoobricate.adminUsername || '',
                  tags: updatedLoobricate.tags || [],
                  members: updatedLoobricate.members || [],
                  admins: updatedLoobricate.admins || []
                });
              }}
            />
          </div>
        ) : null;
      case 'MemoryBank':
        return (
          <div className="memory-bank-container scroll-enabled">
            <MemoryBank 
              onClose={() => setView('Profile')}
              setView={setView}
            />
          </div>
        );
      default:
        return (
          <div className="profile-container scroll-enabled">
            <Profile toggleView={setView} setActiveLoobricate={setActiveLoobricate} />
          </div>
        );
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-background-primary">
      {/* Main content area - only overflow hidden on Chat view */}
      <main className={`flex-1 relative ${view === 'Chat' ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden'}`}>
        {renderView()}
      </main>
      
      {/* Bottom navigation */}
      <Navigation currentView={view} onViewChange={setView} />
      
      {/* Companion selection overlay */}
      {showCompanionSelection && (
        <CompanionSelection 
          isOpen={showCompanionSelection}
          onSelect={handleCompanionSelect} 
          onClose={() => setShowCompanionSelection(false)} 
        />
      )}

      {/* Offering Profile Modal */}
      {activeOffering && (
        <VenueProfile
          offering={activeOffering}
          onClose={() => {
            setActiveOffering(null);
            setIsOfferingModalOpen(false);
          }}
        />
      )}
    </div>
  );
};

export default function HomePage() {
  return (
    <ModalProvider>
      <PageContent />
    </ModalProvider>
  );
}
