'use client';

import React, { useState, useEffect } from "react";
import VibeEntity from "./VibeEntity";

// Define the structure of history entries
interface HistoryEntry {
  action: string;
  date: string;
  location: string;
}

// Define the props for the GearProfile component
interface GearProfileProps {
  gear: {
    id: string;
    name: string;
    description: string;
    status: string;
    history: HistoryEntry[];
    loobricateId: string; // ID of the associated loobricate
    photos: string[]; // Add this line for photo URLs
  };
  onClose: () => void;
  onAddToMap?: () => void;
}

const GearProfile: React.FC<GearProfileProps> = ({ gear, onClose }) => {
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number>(0);
  const [showVibeEntity, setShowVibeEntity] = useState<boolean>(false);

  return (
    <div
      className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-70 backdrop-blur-sm z-50 px-4 sm:px-6 md:px-8"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-white dark:bg-gray-900 text-gray-900 dark:text-white rounded-xl w-full max-w-2xl p-6 relative overflow-y-auto max-h-[90vh] shadow-2xl">
        {/* Close button */}
        <button
          className="absolute top-4 right-4 text-2xl text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-white transition-colors"
          onClick={onClose}
        >
          ×
        </button>

        {/* Header Section */}
        <div className="mb-6 text-center">
          <h2 className="text-3xl font-bold mb-2">{gear.name}</h2>
          <p className="text-gray-600 dark:text-gray-400 text-lg">{gear.description}</p>
        </div>

        {/* Main Image Gallery */}
        {gear.photos && gear.photos.length > 0 && (
          <div className="mb-8">
            <div className="relative w-full h-[400px] mb-4 rounded-lg overflow-hidden">
              <img
                src={gear.photos[selectedPhotoIndex]}
                alt={`${gear.name} - Photo ${selectedPhotoIndex + 1}`}
                className="w-full h-full object-contain bg-gray-100 dark:bg-gray-800"
              />
              {gear.photos.length > 1 && (
                <div className="absolute inset-x-0 bottom-0 flex justify-center space-x-2 p-4 bg-gradient-to-t from-black/50 to-transparent">
                  {gear.photos.map((_, index) => (
                    <button
                      key={index}
                      className={`w-2 h-2 rounded-full transition-all ${
                        selectedPhotoIndex === index 
                          ? 'bg-white w-4' 
                          : 'bg-white/50 hover:bg-white/75'
                      }`}
                      onClick={() => setSelectedPhotoIndex(index)}
                    />
                  ))}
                </div>
              )}
              {gear.photos.length > 1 && (
                <>
                  <button
                    className="absolute left-4 top-1/2 transform -translate-y-1/2 bg-black/50 hover:bg-black/75 text-white rounded-full p-3 transition-all"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPhotoIndex((prev) => 
                        prev === 0 ? gear.photos.length - 1 : prev - 1
                      );
                    }}
                  >
                    ←
                  </button>
                  <button
                    className="absolute right-4 top-1/2 transform -translate-y-1/2 bg-black/50 hover:bg-black/75 text-white rounded-full p-3 transition-all"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPhotoIndex((prev) => 
                        prev === gear.photos.length - 1 ? 0 : prev + 1
                      );
                    }}
                  >
                    →
                  </button>
                </>
              )}
            </div>
            {gear.photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-2 px-1">
                {gear.photos.map((photo, index) => (
                  <img
                    key={index}
                    src={photo}
                    alt={`${gear.name} - Thumbnail ${index + 1}`}
                    className={`w-20 h-20 object-cover rounded-lg cursor-pointer transition-all
                      ${selectedPhotoIndex === index 
                        ? 'ring-2 ring-blue-500 ring-offset-2' 
                        : 'opacity-70 hover:opacity-100'
                      }`}
                    onClick={() => setSelectedPhotoIndex(index)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Status and Actions Section */}
        <div className="flex items-center justify-between mb-6 p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <div className="flex items-center space-x-2">
            <span className={`w-3 h-3 rounded-full ${
              gear.status === 'available' ? 'bg-green-500' : 'bg-yellow-500'
            }`} />
            <span className="font-medium">{gear.status}</span>
          </div>
          <button
            onClick={() => alert("Feature coming soon!")}
            className="px-4 py-2 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white rounded-lg transition-all"
          >
            Add to Map
          </button>
        </div>

        {/* History Section */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold">History</h3>
            <button
              onClick={() => setShowVibeEntity(!showVibeEntity)}
              className="text-blue-500 hover:text-blue-600 transition-colors"
            >
              {showVibeEntity ? 'Hide Vibe' : 'Show Vibe'}
            </button>
          </div>
          
          {showVibeEntity && (
            <div className="relative h-40 mb-4 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800">
              <VibeEntity 
                entityId={gear.loobricateId}
                className="gear-vibe-entity"
                onStateUpdate={async (state) => {
                  try {
                    await fetch('/api/vibe_entities', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ id: gear.loobricateId, state })
                    });
                  } catch (error) {
                    console.error('Failed to update vibe state:', error);
                  }
                }}
              />
            </div>
          )}

          <div className="space-y-2">
            {gear.history.map((entry, index) => (
              <div 
                key={index} 
                className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg flex items-center justify-between"
              >
                <div>
                  <span className="font-medium">{entry.action}</span>
                  <span className="text-gray-500 dark:text-gray-400"> at {entry.location}</span>
                </div>
                <span className="text-sm text-gray-500 dark:text-gray-400">{entry.date}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default GearProfile;
