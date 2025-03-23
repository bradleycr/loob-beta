"use client";

import React, { useState, useEffect } from "react";
import { useGlobalState } from '../components/GlobalStateContext';
import { ModalProvider, useModal } from '../components/ModalContext';
import dynamic from 'next/dynamic';

// Dynamically import components that might cause hydration issues
const Profile = dynamic(() => import('../components/Profile').then(mod => ({ default: mod.Profile })), {
  ssr: false
});
// Use BurningManToggle instead of Map directly
const BurningManToggle = dynamic(() => import('../components/BurningManToggle').then(mod => ({ default: mod.BurningManToggle })), {
  ssr: false
});
const Chat = dynamic(() => import('../components/Chat').then(mod => ({ default: mod.Chat })), {
  ssr: false
});
const NFCReader = dynamic(() => import('../components/NFCReader').then(mod => ({ default: mod.NFCReader })), {
  ssr: false
});
const AddEntry = dynamic(() => import('../components/AddEntry').then(mod => ({ default: mod.AddEntry })), {
  ssr: false
});
const LoobricateProfile = dynamic(() => import('../components/LoobricateProfile').then(mod => ({ default: mod.LoobricateProfile })), {
  ssr: false
});
const CompanionSelection = dynamic(() => import('../components/CompanionSelection').then(mod => ({ default: mod.CompanionSelection })), {
  ssr: false
});
const Navigation = dynamic(() => import('../components/Navigation').then(mod => ({ default: mod.Navigation })), {
  ssr: false
});
const VenueProfile = dynamic(() => import('../components/VenueProfile').then(mod => ({ default: mod.VenueProfile })), {
  ssr: false
});

export type ViewType = 'Profile' | 'Map' | 'Chat' | 'NFCReader' | 'AddEntry' | 'LoobricateProfile' | 'EditEntry';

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
    switch (view) {
      case 'Profile':
        return <Profile toggleView={setView} setActiveLoobricate={setActiveLoobricate} />;
      case 'Map':
        // Use BurningManToggle instead of Map
        return <BurningManToggle onShowLoobricate={navigateToLoobricate} />;
      case 'Chat':
        return <Chat />;
      case 'NFCReader':
        return <NFCReader />;
      case 'AddEntry':
        return <AddEntry />;
      case 'LoobricateProfile':
        return activeLoobricate ? (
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
        ) : null;
      default:
        return <Profile toggleView={setView} setActiveLoobricate={setActiveLoobricate} />;
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-background-primary">
      {/* Main content area */}
      <main className="flex-1 relative">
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
