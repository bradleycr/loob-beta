'use client';

import React, { useState } from 'react';
import { ListingsCards } from './ListingsCards';
import { ListingCard, Listing } from './ListingCard';

/**
 * Example component that demonstrates different ways to use the ListingsCards component
 */
export const ListingsExample: React.FC = () => {
  // Sample listings data for demonstration
  const sampleListings: Listing[] = [
    {
      id: '1',
      title: 'DJ Equipment for Rent',
      description: 'Professional DJ setup including mixer, turntables, and speakers. Perfect for small to medium events.',
      type: 'Gear',
      photos: {
        gallery: [
          'https://images.unsplash.com/photo-1571816119607-57e48af1caa9?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80'
        ]
      },
      author: {
        name: 'DJ Techno',
        location: 'Berlin, Germany'
      },
      metadata: {
        createdAt: '2023-06-15T12:00:00Z'
      },
      tags: ['music', 'dj', 'equipment', 'rental']
    },
    {
      id: '2',
      title: 'Live Music Performance',
      description: 'Experienced band available for events. We play a mix of jazz, funk, and soul music.',
      type: 'Talent',
      photos: {
        gallery: [
          'https://images.unsplash.com/photo-1501612780327-45045538702b?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80'
        ]
      },
      author: {
        name: 'The Groove Collective',
        location: 'Berlin, Germany'
      },
      metadata: {
        createdAt: '2023-06-20T15:30:00Z'
      },
      tags: ['music', 'band', 'live', 'performance']
    },
    {
      id: '3',
      title: 'Underground Venue for Events',
      description: 'Unique underground venue available for parties, exhibitions, and cultural events. Capacity: 150 people.',
      type: 'Venue',
      photos: {
        gallery: [
          'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80'
        ]
      },
      author: {
        name: 'Underground Spaces',
        location: 'Berlin, Germany'
      },
      metadata: {
        createdAt: '2023-06-25T10:15:00Z'
      },
      location: {
        address: 'Revaler Str. 99, 10245 Berlin',
        lat: 52.5079,
        lon: 13.4637
      },
      tags: ['venue', 'underground', 'events', 'party']
    },
    {
      id: '4',
      title: 'Sound Engineer Available',
      description: 'Professional sound engineer with 10+ years of experience in live events and studio recording.',
      type: 'Talent',
      photos: {
        gallery: [
          'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80'
        ]
      },
      author: {
        name: 'SoundMaster',
        location: 'Berlin, Germany'
      },
      metadata: {
        createdAt: '2023-07-01T09:00:00Z'
      },
      tags: ['sound', 'engineer', 'audio', 'professional']
    },
    {
      id: '5',
      title: 'Vintage Synthesizers Collection',
      description: 'Rare collection of vintage synthesizers available for studio sessions or events. Includes Moog, Roland, and Korg classics.',
      type: 'Gear',
      photos: {
        gallery: [
          'https://images.unsplash.com/photo-1598395927056-8d895e701c3b?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80'
        ]
      },
      author: {
        name: 'Analog Dreams',
        location: 'Berlin, Germany'
      },
      metadata: {
        createdAt: '2023-07-05T14:45:00Z'
      },
      tags: ['synthesizer', 'vintage', 'analog', 'music']
    },
    {
      id: '6',
      title: 'Rooftop Party Space',
      description: 'Beautiful rooftop venue with panoramic city views. Perfect for summer parties and events.',
      type: 'Venue',
      photos: {
        gallery: [
          'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80'
        ]
      },
      author: {
        name: 'Sky High Events',
        location: 'Berlin, Germany'
      },
      metadata: {
        createdAt: '2023-07-10T11:30:00Z'
      },
      location: {
        address: 'Alexanderplatz 1, 10178 Berlin',
        lat: 52.5219,
        lon: 13.4132
      },
      tags: ['rooftop', 'venue', 'party', 'summer']
    }
  ];

  // State for the selected listing in the single card example
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);

  // Handle listing click
  const handleListingClick = (listing: Listing) => {
    console.log('Listing clicked:', listing);
    alert(`You clicked on: ${listing.title}`);
  };

  // Handle single card selection
  const handleSingleCardSelect = (listing: Listing) => {
    setSelectedListing(listing);
  };

  return (
    <div className="listings-example-container">
      <h1 className="text-3xl font-bold mb-8">ListingsCards Component Examples</h1>
      
      {/* Example 1: Full featured grid view */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Example 1: Full Featured Grid View</h2>
        <p className="mb-4">This example shows the ListingsCards component with all features enabled in grid view.</p>
        
        <ListingsCards
          listings={sampleListings}
          title="Community Listings"
          onListingClick={handleListingClick}
          defaultViewMode="grid"
          showSearch={true}
          showTypeFilter={true}
          showSortOrder={true}
          showItemsPerPage={true}
          showViewModeToggle={true}
          showAddNew={true}
          onAddNew={() => alert('Add new listing clicked')}
          emptyStateMessage="No listings found. Be the first to add one!"
        />
      </section>
      
      {/* Example 2: List view with minimal controls */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Example 2: List View with Minimal Controls</h2>
        <p className="mb-4">This example shows the ListingsCards component in list view with minimal controls.</p>
        
        <ListingsCards
          listings={sampleListings}
          title="Recent Listings"
          onListingClick={handleListingClick}
          defaultViewMode="list"
          showSearch={true}
          showTypeFilter={false}
          showSortOrder={false}
          showItemsPerPage={false}
          showViewModeToggle={false}
          showAddNew={false}
        />
      </section>
      
      {/* Example 3: Compact cards with limited items */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Example 3: Compact Cards with Limited Items</h2>
        <p className="mb-4">This example shows compact cards with a maximum of 3 items displayed.</p>
        
        <ListingsCards
          listings={sampleListings}
          title="Featured Listings"
          onListingClick={handleListingClick}
          cardMode="compact"
          maxListings={3}
          showSearch={false}
          showTypeFilter={false}
          showSortOrder={false}
          showItemsPerPage={false}
          showViewModeToggle={false}
          showPagination={false}
        />
      </section>
      
      {/* Example 4: Chat-style cards */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Example 4: Chat-Style Cards</h2>
        <p className="mb-4">This example shows how the cards would appear in a chat interface.</p>
        
        <div className="chat-simulation p-4 bg-gray-900 rounded-lg">
          <div className="chat-message mb-4">
            <p className="text-gray-300 mb-2">Here are some listings that match your search:</p>
            
            <div className="chat-listings">
              <ListingsCards
                listings={sampleListings.slice(0, 2)}
                cardMode="chat"
                showHeader={false}
                showViewButton={true}
                showAuthor={false}
                onListingClick={handleListingClick}
              />
            </div>
          </div>
          
          <div className="chat-message mb-4">
            <p className="text-gray-300 mb-2">Would you like to see more options?</p>
          </div>
        </div>
      </section>
      
      {/* Example 5: Single card usage */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Example 5: Single Card Usage</h2>
        <p className="mb-4">This example shows how to use a single ListingCard component directly.</p>
        
        <div className="flex flex-col md:flex-row gap-6">
          <div className="w-full md:w-1/3">
            <h3 className="text-xl font-medium mb-3">Select a listing:</h3>
            <div className="listing-selector">
              {sampleListings.map(listing => (
                <button
                  key={listing.id}
                  className={`block w-full text-left p-3 mb-2 rounded-lg ${
                    selectedListing?.id === listing.id 
                      ? 'bg-gradient-to-r from-brand-peach to-brand-rose text-dark'
                      : 'bg-gray-800 text-white hover:bg-gray-700'
                  }`}
                  onClick={() => handleSingleCardSelect(listing)}
                >
                  {listing.title}
                </button>
              ))}
            </div>
          </div>
          
          <div className="w-full md:w-2/3">
            <h3 className="text-xl font-medium mb-3">Selected listing card:</h3>
            {selectedListing ? (
              <ListingCard
                listing={selectedListing}
                onClick={handleListingClick}
                mode="grid"
                showViewButton={true}
                showAuthor={true}
                showDate={true}
              />
            ) : (
              <div className="p-6 bg-gray-800 rounded-lg text-center">
                <p className="text-gray-400">Select a listing to display its card</p>
              </div>
            )}
          </div>
        </div>
      </section>
      
      {/* Example 6: AI Function Call Simulation */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Example 6: AI Function Call Simulation</h2>
        <p className="mb-4">This example simulates how an AI might display listings based on a function call.</p>
        
        <div className="ai-function-simulation p-6 bg-gray-900 rounded-lg">
          <div className="ai-message mb-4">
            <p className="text-gray-300 mb-2">
              <span className="text-brand-peach">AI:</span> I found 2 venues that match your criteria:
            </p>
            
            <div className="ai-listings">
              {sampleListings
                .filter(listing => listing.type === 'Venue')
                .slice(0, 2)
                .map(listing => (
                  <ListingCard
                    key={listing.id}
                    listing={listing}
                    onClick={handleListingClick}
                    mode="chat"
                    showViewButton={true}
                    showAuthor={true}
                    showDate={false}
                  />
                ))
              }
            </div>
            
            <p className="text-gray-300 mt-4">Would you like more information about any of these venues?</p>
          </div>
        </div>
      </section>
    </div>
  );
}; 