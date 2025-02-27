"use client";

import React, { useState, useEffect } from "react";
import { useGlobalState } from '../components/GlobalStateContext';
import { ModalProvider, useModal } from '../components/ModalContext';
import { Profile } from '../components/Profile';
import { Map } from '../components/Map';
import { NFCReader } from '../components/NFCReader';
import { AddEntry } from '../components/AddEntry';
import { LoobricateProfile } from '../components/LoobricateProfile';
import { CompanionSelection } from '../components/CompanionSelection';
import { Chat } from '../components/Chat';
import { Navigation } from '../components/Navigation';
import { VenueProfile as OfferingProfile } from '../components/VenueProfile';
import '../styles/modal.css';
import { Offering } from '../types/offering';

export type ViewType = 'Profile' | 'Map' | 'Chat' | 'NFCReader' | 'AddEntry' | 'LoobricateProfile' | 'EditEntry';

const PageContent = () => {
  const { 
    hasChosenCompanion, 
    setUserState, 
    activeCompanion,
    isAnonymous,
    view,
    setView,
    activeLoobricate,
    setActiveLoobricate
  } = useGlobalState();

  const { activeOffering, setActiveOffering, isOfferingModalOpen, setIsOfferingModalOpen } = useModal();

  // Show companion selection for logged-in users without a companion
  const [showCompanionSelection, setShowCompanionSelection] = useState(false);

  // Make sure the offering has the required createdAt field
  useEffect(() => {
    if (activeOffering && !activeOffering.createdAt) {
      setActiveOffering({
        ...activeOffering,
        createdAt: new Date().toISOString(),
        images: activeOffering.images || []
      });
    }
  }, [activeOffering, setActiveOffering]);

  useEffect(() => {
    const shouldShowSelection = !isAnonymous && !hasChosenCompanion && !activeCompanion;
    setShowCompanionSelection(shouldShowSelection);
  }, [isAnonymous, hasChosenCompanion, activeCompanion]);

  const handleCompanionSelect = (servitor: any) => {
    setUserState({ 
      activeCompanion: servitor,
      hasChosenCompanion: true 
    });
    setShowCompanionSelection(false);
  };

  // Render the current view as a full-screen component
  const renderView = () => {
    switch (view) {
      case 'Profile':
        return <Profile />;
      case 'Map':
        return <Map />;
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
        return <Profile />;
    }
  };

  return (
    <div className="w-full h-full flex flex-col">
      {/* Main content area */}
      <main className="flex-1 relative">
        {renderView()}
      </main>

      {/* Bottom navigation */}
      <Navigation 
        currentView={view} 
        onViewChange={setView}
      />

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
        <OfferingProfile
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

export default function Page() {
  return (
    <ModalProvider>
      <PageContent />
    </ModalProvider>
  );
}
