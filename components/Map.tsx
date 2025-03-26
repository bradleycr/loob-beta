"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import dynamic from 'next/dynamic';
import 'leaflet/dist/leaflet.css';
import "./Map.css";
import './PlayaMapGlobal.css';
import { GlobalStateContext } from './GlobalStateContext';

// Import Leaflet types but not the actual library (which would cause SSR issues)
import type { Map as LeafletMap } from 'leaflet';

// Dynamically import each react-leaflet component separately
const MapContainer = dynamic(
  () => import('react-leaflet').then(mod => mod.MapContainer),
  { ssr: false }
);

const ImageOverlay = dynamic(
  () => import('react-leaflet').then(mod => mod.ImageOverlay),
  { ssr: false }
);

const TileLayer = dynamic(
  () => import('react-leaflet').then(mod => mod.TileLayer),
  { ssr: false }
);

const ZoomControl = dynamic(
  () => import('react-leaflet').then(mod => mod.ZoomControl),
  { ssr: false }
);

const Marker = dynamic(
  () => import('react-leaflet').then(mod => mod.Marker),
  { ssr: false }
);

const Popup = dynamic(
  () => import('react-leaflet').then(mod => mod.Popup),
  { ssr: false }
);

// Camp marker types for PlayaMap
export interface CampMarker {
  id: string;
  name: string;
  description: string;
  latitude: number;
  longitude: number;
  location_string: string;
  landmark?: string;
  playa_location?: {
    frontage: string;
    intersection: string;
    intersection_type: string;
    dimensions?: string;
    exact_location?: string;
  };
  uid?: string;
  year?: number;
  color?: string;
  url?: string;
  contact_email?: string;
  hometown?: string;
}

// Burning Man's approximate geographic location
const PLAYA_CENTER: [number, number] = [40.786, -119.206];

// Create a canvas-based fallback for the playa map
const FallbackPlayaMap = dynamic(
  () => Promise.resolve(() => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      // Draw desert background
      const desertGradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      desertGradient.addColorStop(0, '#e5d8c0');
      desertGradient.addColorStop(1, '#d4c4a8');
      ctx.fillStyle = desertGradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Draw circular layout of Black Rock City
      ctx.strokeStyle = '#8c7a5b';
      ctx.lineWidth = 2;
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      const radius = Math.min(canvas.width, canvas.height) * 0.4;
      
      // Draw concentric circles for streets with labels
      const streets = ['Esplanade', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];
      for (let i = 0; i < streets.length; i++) {
        const streetRadius = radius * (0.6 + (i * 0.04));
        
        // Draw the street circle
        ctx.beginPath();
        ctx.arc(centerX, centerY, streetRadius, 0, Math.PI * 2);
        ctx.stroke();
        
        // Add street label at 12 o'clock position
        ctx.save();
        ctx.fillStyle = '#8c7a5b';
        ctx.font = '14px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(streets[i], centerX, centerY - streetRadius - 5);
        ctx.restore();
      }
      
      // Add BRC text and compass
      ctx.fillStyle = '#000';
      ctx.font = 'bold 24px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('Black Rock City', centerX, 40);
      
    }, []);
    
    return (
      <canvas 
        ref={canvasRef} 
        width={1000} 
        height={1000} 
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
    );
  }),
  { ssr: false }
);

// Fix for Leaflet marker icons with Next.js
const fixLeafletMarkerIcons = () => {
  if (typeof window !== 'undefined') {
    // Import Leaflet here to avoid SSR issues
    const L = require('leaflet');
    
    // @ts-ignore - Leaflet's icon imports need to be set up this way for Next.js
    delete L.Icon.Default.prototype._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: '/images/marker-icon-2x.png',
      iconUrl: '/images/marker-icon.png',
      shadowUrl: '/images/marker-shadow.png',
    });
  }
};

// Cleanup function for Leaflet maps
const cleanupLeaflet = () => {
  if (typeof window !== 'undefined') {
    // Get Leaflet instance
    const L = require('leaflet');
    
    try {
      // Find all Leaflet containers in the DOM
      const containers = document.querySelectorAll('.leaflet-container');
      
      // For each container, attempt to remove the map
      containers.forEach((container) => {
        try {
          if (container.parentNode) {
            container.innerHTML = '';
            container.classList.remove('leaflet-container');
          }
        } catch (e) {
          console.error('Error cleaning up leaflet container:', e);
        }
      });
      
      // Remove any remaining Leaflet-related elements from the DOM
      const leafletElements = document.querySelectorAll(
        '.leaflet-control, .leaflet-pane, .leaflet-marker-pane, .leaflet-overlay-pane'
      );
      
      leafletElements.forEach(el => {
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
      });
    } catch (e) {
      console.error('Error during leaflet cleanup:', e);
    }
  }
};

const Map: React.FC = () => {
  // State
  const [isMapLoading, setIsMapLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [camps, setCamps] = useState<CampMarker[]>([]);
  const [filteredCamps, setFilteredCamps] = useState<CampMarker[]>([]);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [selectedCamp, setSelectedCamp] = useState<CampMarker | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  
  // Refs
  const mapRef = useRef<LeafletMap | null>(null);
  const isMountedRef = useRef(true);
  
  // Playa Map boundaries
  const imageBounds = [
    [40.775, -119.215], // Southwest corner
    [40.8, -119.195]    // Northeast corner
  ] as [[number, number], [number, number]];

  // Path to playa map images
  const mapImageUrl = '/images/playa_map.png';
  const fallbackMapImageUrl = '/images/playa_map_fallback.png';
  
  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    
    return () => {
      isMountedRef.current = false;
      cleanupLeaflet();
    };
  }, []);
  
  // Initialize Leaflet icons
  useEffect(() => {
    if (typeof window === 'undefined') return;
    fixLeafletMarkerIcons();
  }, []);
  
  // Load camp data from API
  useEffect(() => {
    setIsMapLoading(true);
    
    async function fetchData() {
      try {
        // Use same API endpoint as ChatModal uses to get data
        const response = await fetch('/api/usersandloobricates');
        
        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (isMountedRef.current) {
          // Process camp data
          const campData = data
            .filter((entry: any) => 
              entry.type === 'venue' || 
              entry.offeringType === 'venue' || 
              entry.location_string
            )
            .map((camp: any) => {
              // Extract coordinates, ensuring we have numbers
              const lat = typeof camp.latitude === 'string' ? parseFloat(camp.latitude) : camp.latitude;
              const lng = typeof camp.longitude === 'string' ? parseFloat(camp.longitude) : camp.longitude;
              
              return {
                id: camp.id || camp.uid || `camp-${Math.random().toString(36).substring(2, 9)}`,
                name: camp.name || camp.title || 'Unnamed Camp',
                description: camp.description || 'No description available',
                latitude: lat || PLAYA_CENTER[0], 
                longitude: lng || PLAYA_CENTER[1],
                location_string: camp.location_string || 'Unknown Location',
                landmark: camp.landmark,
                playa_location: camp.location || camp.playa_location,
                uid: camp.uid,
                year: camp.year || 2024,
                color: getCampColor(camp),
                url: camp.url,
                contact_email: camp.contact_email,
                hometown: camp.hometown
              };
            })
            .filter((camp: CampMarker) => 
              camp.name && 
              camp.location_string && 
              camp.latitude && 
              camp.longitude
            );
          
          console.log(`Loaded ${campData.length} camps from API`);
          setCamps(campData);
          setFilteredCamps(campData);
          setIsMapLoading(false);
        }
      } catch (err) {
        console.error('Error fetching camp data:', err);
        if (isMountedRef.current) {
          setError('Failed to load camp data. Please try again later.');
          setIsMapLoading(false);
        }
      }
    }
    
    // Set a timeout to simulate loading and ensure proper UI feedback
    const timer = setTimeout(() => {
      if (isMountedRef.current) {
        fetchData();
      }
    }, 500);
    
    return () => clearTimeout(timer);
  }, []);
  
  // Filter camps based on search and filter
  useEffect(() => {
    if (!camps.length) return;
    
    let filtered = [...camps];
    
    // Apply search filter
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(camp => 
        camp.name.toLowerCase().includes(term) || 
        (camp.description && camp.description.toLowerCase().includes(term)) ||
        (camp.location_string && camp.location_string.toLowerCase().includes(term)) ||
        (camp.landmark && camp.landmark.toLowerCase().includes(term))
      );
    }
    
    // Apply category filter
    if (filter !== 'all') {
      if (filter === 'esplanade') {
        filtered = filtered.filter(camp => 
          camp.playa_location?.frontage === 'Esplanade' ||
          camp.location_string.includes('Esplanade')
        );
      } else if (filter.startsWith('time')) {
        filtered = filtered.filter(camp => {
          const match = camp.location_string.match(/\d+:\d+/);
          return match !== null;
        });
      } else {
        filtered = filtered.filter(camp => 
          camp.playa_location?.frontage === filter.toUpperCase() ||
          camp.location_string.includes(` ${filter.toUpperCase()} `) ||
          camp.location_string.includes(`${filter.toUpperCase()} &`)
        );
      }
    }
    
    setFilteredCamps(filtered);
  }, [camps, searchTerm, filter]);
  
  // Simulate user location at Black Rock City
  useEffect(() => {
    // Set default user location at Black Rock City
    setUserLocation(PLAYA_CENTER);
  }, []);
  
  // Helper function to determine camp marker color based on playa location
  function getCampColor(camp: any): string {
    if (!camp.playa_location?.frontage && !camp.location_string) return '#FF5733'; // Default color
    
    // Get the frontage/street to determine color
    const frontage = camp.playa_location?.frontage || '';
    const locationString = camp.location_string || '';
    
    // Simple color mapping based on frontage
    if (frontage.includes('Esplanade') || locationString.includes('Esplanade')) return '#FFD700'; // Gold for Esplanade
    if (frontage.includes('A') || locationString.includes(' A ')) return '#FF5733'; // Orange
    if (frontage.includes('B') || locationString.includes(' B ')) return '#C70039'; // Red
    if (frontage.includes('C') || locationString.includes(' C ')) return '#900C3F'; // Dark red
    if (frontage.includes('D') || locationString.includes(' D ')) return '#581845'; // Purple
    if (frontage.includes('E') || locationString.includes(' E ')) return '#2E86C1'; // Blue
    if (frontage.includes('F') || locationString.includes(' F ')) return '#17A589'; // Teal
    if (frontage.includes('G') || locationString.includes(' G ')) return '#28B463'; // Green
    if (frontage.includes('H') || locationString.includes(' H ')) return '#D4AC0D'; // Yellow
    if (frontage.includes('I') || locationString.includes(' I ')) return '#E67E22'; // Orange
    if (frontage.includes('J') || locationString.includes(' J ')) return '#A04000'; // Brown
    if (frontage.includes('K') || locationString.includes(' K ')) return '#839192'; // Gray
    if (frontage.includes('L') || locationString.includes(' L ')) return '#2C3E50'; // Dark blue
    
    // For numeric streets (time streets)
    if (/\d:\d+/.test(locationString)) return '#5DADE2'; // Light blue for time streets
    
    return '#FF5733'; // Default fallback
  }
  
  // Handle search input
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  // Handle filter change
  const handleFilterChange = (newFilter: string) => {
    setFilter(newFilter);
  };
  
  // Toggle drawer for camp details
  const toggleDrawer = () => {
    setDrawerOpen(prev => !prev);
  };
  
  // Handle camp selection
  const handleCampSelect = (camp: CampMarker) => {
    setSelectedCamp(camp);
    setDrawerOpen(true);
    
    // Center map on selected camp
    if (mapRef.current) {
      mapRef.current.flyTo([camp.latitude, camp.longitude], 16, {
        animate: true,
        duration: 0.8
      });
    }
  };
  
  // Get location string text for display
  const getLocationText = (camp: CampMarker) => {
    if (!camp.playa_location) return camp.location_string;
    
    const loc = camp.playa_location;
    return `${loc.frontage} & ${loc.intersection} ${loc.exact_location ? `(${loc.exact_location})` : ''}`;
  };
  
  // Helper function to create custom marker icons for camps
  const createCampMarker = useCallback((camp: CampMarker) => {
    if (typeof window === 'undefined') return null;
    
    // Import Leaflet dynamically to avoid SSR issues
    const L = require('leaflet');
    
    // Create color class name
    const colorClass = camp.color?.replace('#', '') || 'default';
    
    // Use a custom icon for camp markers
    return new L.Icon({
      iconUrl: '/images/camp-marker.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
      shadowUrl: '/images/marker-shadow.png',
      shadowSize: [41, 41],
      className: `camp-marker camp-marker-${colorClass}`
    });
  }, []);
  
  return (
    <div className="map-container" data-testid="map-container">
      <div className="playa-map-container" style={{ width: '100%', height: '100%', position: 'relative' }}>
        {/* Search and Filter UI */}
        <div className="playa-map-controls">
          <div className="search-container">
            <input
              type="text"
              placeholder="Search camps..."
              value={searchTerm}
              onChange={handleSearchChange}
              className="search-input"
            />
            <div className="filter-buttons">
              <button 
                className={`filter-btn ${filter === 'all' ? 'active' : ''}`} 
                onClick={() => handleFilterChange('all')}
              >
                All
              </button>
              <button 
                className={`filter-btn ${filter === 'esplanade' ? 'active' : ''}`} 
                onClick={() => handleFilterChange('esplanade')}
              >
                Esplanade
              </button>
              <button 
                className={`filter-btn ${filter === 'time' ? 'active' : ''}`} 
                onClick={() => handleFilterChange('time')}
              >
                Time Streets
              </button>
              {/* Street filter buttons */}
              {['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'].map((street) => (
                <button
                  key={street}
                  className={`filter-btn ${filter === street ? 'active' : ''}`}
                  onClick={() => handleFilterChange(street)}
                >
                  {street.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
        
        {/* Loading Overlay */}
        {isMapLoading && (
          <div className="loading-overlay">
            <div className="spinner"></div>
            <p>Loading Playa Map...</p>
          </div>
        )}
        
        {/* Error Overlay */}
        {error && (
          <div className="error-overlay">
            <p>{error}</p>
            <button onClick={() => setError(null)}>Try Again</button>
          </div>
        )}
        
        {/* Map Container */}
        {!isMapLoading && !error && typeof window !== 'undefined' && (
          <MapContainer
            key={`playa-map-${Date.now()}`}
            center={PLAYA_CENTER}
            zoom={14}
            zoomControl={false}
            style={{ width: '100%', height: '100%' }}
            ref={(map) => {
              if (map) {
                mapRef.current = map;
              }
            }}
          >
            {/* Zoom Controls */}
            <ZoomControl position="bottomright" />
            
            {/* Map Image Overlay */}
            <ImageOverlay
              url={mapImageUrl}
              bounds={imageBounds}
              opacity={1}
              eventHandlers={{
                load: () => setImageLoaded(true),
                error: () => {
                  // If primary image fails, try fallback
                  console.log("Primary image failed, trying fallback");
                  setImageFailed(true);
                }
              }}
            />
            
            {/* Fallback if image failed */}
            {imageFailed && (
              <ImageOverlay
                url={fallbackMapImageUrl}
                bounds={imageBounds}
                opacity={1}
                eventHandlers={{
                  load: () => {
                    console.log("Fallback image loaded successfully");
                    setImageLoaded(true);
                    setImageFailed(false);
                  },
                  error: () => {
                    console.log("Fallback image also failed");
                    setImageFailed(true);
                  }
                }}
              />
            )}
            
            {/* Canvas fallback if both images fail */}
            {imageFailed && <FallbackPlayaMap />}
            
            {/* Camp Markers */}
            {filteredCamps.map((camp) => (
              <Marker
                key={`camp-${camp.id}`}
                position={[camp.latitude, camp.longitude]}
                icon={createCampMarker(camp)}
                eventHandlers={{
                  click: () => handleCampSelect(camp)
                }}
              >
                <Popup>
                  <div className="camp-popup">
                    <h3>{camp.name}</h3>
                    {camp.location_string && (
                      <p className="location">{getLocationText(camp)}</p>
                    )}
                    {camp.description && (
                      <p className="description">{camp.description}</p>
                    )}
                  </div>
                </Popup>
              </Marker>
            ))}
            
            {/* User Location Marker */}
            {userLocation && (
              <Marker
                position={userLocation}
                icon={
                  new (require('leaflet')).Icon({
                    iconUrl: '/images/user-marker.png',
                    iconSize: [25, 25],
                    iconAnchor: [12, 12],
                    popupAnchor: [0, -10],
                    className: 'user-marker-icon'
                  })
                }
              >
                <Popup>You are here</Popup>
              </Marker>
            )}
          </MapContainer>
        )}
        
        {/* Camp Details Drawer */}
        {selectedCamp && (
          <div className={`camp-drawer ${drawerOpen ? 'open' : ''}`}>
            <button className="close-drawer" onClick={toggleDrawer}>×</button>
            <div className="camp-details">
              <h2>{selectedCamp.name}</h2>
              {selectedCamp.location_string && (
                <p className="location"><strong>Location:</strong> {getLocationText(selectedCamp)}</p>
              )}
              {selectedCamp.description && (
                <div className="description">
                  <h3>About</h3>
                  <p>{selectedCamp.description}</p>
                </div>
              )}
              {selectedCamp.url && (
                <div className="camp-links">
                  <a href={selectedCamp.url} target="_blank" rel="noopener noreferrer">
                    Visit Camp Website
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
        
        {/* Styles */}
        <style jsx>{`
          .playa-map-container {
            position: relative;
            width: 100%;
            height: 100%;
            overflow: hidden;
          }
          
          .playa-map-controls {
            position: absolute;
            top: 10px;
            left: 10px;
            right: 10px;
            z-index: 1000;
            background: rgba(255, 255, 255, 0.9);
            padding: 10px;
            border-radius: 4px;
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
          }
          
          .search-input {
            width: 100%;
            padding: 8px 12px;
            border: 1px solid #ccc;
            border-radius: 4px;
            font-size: 16px;
          }
          
          .filter-buttons {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
            margin-top: 10px;
          }
          
          .filter-btn {
            background: #eee;
            border: none;
            padding: 5px 10px;
            border-radius: 3px;
            cursor: pointer;
            font-size: 14px;
          }
          
          .filter-btn.active {
            background: #007bff;
            color: white;
          }
          
          .loading-overlay, .error-overlay {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(255, 255, 255, 0.9);
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            z-index: 1000;
          }
          
          .spinner {
            border: 4px solid rgba(0, 0, 0, 0.1);
            width: 36px;
            height: 36px;
            border-radius: 50%;
            border-left-color: #007bff;
            animation: spin 1s linear infinite;
            margin-bottom: 10px;
          }
          
          .camp-drawer {
            position: absolute;
            bottom: -100%;
            left: 0;
            right: 0;
            height: 50%; 
            background: white;
            box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.1);
            transition: bottom 0.3s ease;
            z-index: 1001;
            padding: 20px;
            overflow-y: auto;
            border-top-left-radius: 15px;
            border-top-right-radius: 15px;
          }
          
          .camp-drawer.open {
            bottom: 0;
          }
          
          .close-drawer {
            position: absolute;
            top: 10px;
            right: 10px;
            background: none;
            border: none;
            font-size: 24px;
            cursor: pointer;
          }
          
          .camp-details h2 {
            margin-top: 0;
            margin-bottom: 10px;
          }
          
          .camp-popup {
            min-width: 200px;
          }
          
          .camp-popup h3 {
            margin-top: 0;
            margin-bottom: 5px;
          }
          
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }

          /* Responsive styles for different screen sizes */
          @media (min-width: 768px) {
            .camp-drawer {
              width: 350px;
              right: auto;
              border-top-left-radius: 0;
              border-top-right-radius: 15px;
              border-bottom-right-radius: 15px;
              height: 100%;
              bottom: 0;
              transform: translateX(-100%);
            }
            
            .camp-drawer.open {
              transform: translateX(0);
            }
          }
        `}</style>
      </div>
    </div>
  );
};

export default Map;