"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import 'leaflet/dist/leaflet.css';
import styles from './PlayaMap.module.css';
import './PlayaMapGlobal.css';
import { FaTimes, FaSearch, FaChevronUp, FaChevronDown, FaCompass, FaMapMarkerAlt, FaInfoCircle, FaFilter } from 'react-icons/fa';

// Import Leaflet types but not the actual library (which would cause SSR issues)
import type { LatLngBounds, LatLng, Icon, Marker as LeafletMarker, LatLngBoundsExpression, Map as LeafletMap } from 'leaflet';

// Use the shared module to import react-leaflet components
const MapContainer = dynamic(
  () => import('react-leaflet').then(mod => mod.MapContainer),
  { ssr: false }
);

const ImageOverlay = dynamic(
  () => import('react-leaflet').then(mod => mod.ImageOverlay),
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

const TileLayer = dynamic(
  () => import('react-leaflet').then(mod => mod.TileLayer),
  { ssr: false }
);

const ZoomControl = dynamic(
  () => import('react-leaflet').then(mod => mod.ZoomControl),
  { ssr: false }
);

// Create a separate centerOnLocation function
const centerOnLocation = (map: any, position: [number, number] | null, zoom = 15) => {
  if (!map || !position) return;
  
  map.flyTo(position, zoom, {
    animate: true,
    duration: 1
  });
};

// Create a simple canvas-based fallback for the playa map
const FallbackPlayaMap = dynamic(
  () => Promise.resolve(() => {
    // This component will render a fallback for the playa map if the image isn't available
    const canvasRef = useRef<HTMLCanvasElement>(null);
    
    // Draw the playa map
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
      
      // Draw The Man at center
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      
      // Draw circular layout of Black Rock City
      ctx.strokeStyle = '#8c7a5b';
      ctx.lineWidth = 2;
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
      
      // Add simple BRC text and compass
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
    // We need to import Leaflet here to avoid SSR issues
    const L = require('leaflet');
    
    // @ts-ignore - Leaflet's icon imports need to be set up in this way for Next.js
    delete L.Icon.Default.prototype._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: '/images/marker-icon-2x.png',
      iconUrl: '/images/marker-icon.png',
      shadowUrl: '/images/marker-shadow.png',
    });
  }
};

// Improved cleanup function for Leaflet maps
const cleanupLeaflet = () => {
  if (typeof window !== 'undefined') {
    // Get Leaflet instance
    const L = require('leaflet');
    
    try {
      // First attempt: check for any map instances that Leaflet knows about
      const knownMapInstances = Object.values((L as any)._leaflet_id_map || {})
        .filter((item: any) => item && typeof item.remove === 'function');
      
      console.log(`Found ${knownMapInstances.length} leaflet map instances to clean up`);
      
      // Remove any known map instances
      knownMapInstances.forEach((map: any) => {
        try {
          if (map && typeof map.remove === 'function') {
            map.remove();
            console.log('Removed leaflet map instance from Leaflet registry');
          }
        } catch (e) {
          console.error('Error removing map instance:', e);
        }
      });
      
      // Second attempt: find all Leaflet containers in the DOM
      const containers = document.querySelectorAll('.leaflet-container');
      console.log(`Found ${containers.length} leaflet containers in DOM`);
      
      // For each container, attempt to get the map instance and remove it
      containers.forEach((container) => {
        try {
          // Try to access the map instance if possible
          const mapInstance = L.DomUtil.get(container);
          if (mapInstance && mapInstance._leaflet_id) {
            try {
              mapInstance.remove();
              console.log('Removed leaflet map instance from DOM container');
            } catch (e) {
              console.error('Error removing map instance from container:', e);
              
              // Fallback: manually clean up the container
              if (container.parentNode) {
                container.innerHTML = '';
                container.classList.remove('leaflet-container');
                console.log('Manually cleaned up leaflet container');
              }
            }
          } else {
            // Fallback: just clean up the container element
            if (container.parentNode) {
              container.innerHTML = '';
              console.log('Cleared leaflet container content');
            }
          }
        } catch (e) {
          console.error('Error accessing leaflet container:', e);
        }
      });
      
      // Final cleanup: remove any Leaflet-related elements from the DOM
      const leafletElements = document.querySelectorAll(
        '.leaflet-control, .leaflet-pane, .leaflet-marker-pane, .leaflet-overlay-pane'
      );
      
      leafletElements.forEach(el => {
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
      });
      
      // Clear all Leaflet's internal references
      if ((L as any)._leaflet_id_map) {
        (L as any)._leaflet_id_map = {};
      }
      
    } catch (e) {
      console.error('Error during complete leaflet cleanup:', e);
    }
  }
};

// Camp marker types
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

interface PlayaMapProps {
  isOpen?: boolean;
  onClose?: () => void;
  className?: string;
  /** Render in Burning Man mode (used by BurningManToggle) */
  isBurningManMode?: boolean;
}

// Burning Man's approximate geographic location
const PLAYA_CENTER: [number, number] = [40.786, -119.206];
const DEFAULT_ZOOM = 14;

// For testing purposes, set to true to always use fallback map
const USE_FALLBACK_FOR_TESTING = false;

// Create a separate FixedMapImage component to handle image loading logic
const FixedMapImage = ({ 
  primary, 
  fallback, 
  bounds, 
  onLoad, 
  onFail 
}: { 
  primary: string; 
  fallback: string; 
  bounds: LatLngBoundsExpression; 
  onLoad: () => void; 
  onFail: () => void;
}) => {
  const [currentImage, setCurrentImage] = useState<string>(primary);
  const [hasTriedFallback, setHasTriedFallback] = useState<boolean>(false);
  
  const handleError = () => {
    if (!hasTriedFallback) {
      console.log("Primary image failed, trying fallback");
      setCurrentImage(fallback);
      setHasTriedFallback(true);
    } else {
      console.log("Fallback image also failed");
      onFail();
    }
  };
  
  return (
    <ImageOverlay
      url={currentImage}
      bounds={bounds}
      opacity={1}
      eventHandlers={{
        load: () => {
          console.log(`${hasTriedFallback ? "Fallback" : "Primary"} image loaded successfully`);
          onLoad();
        },
        error: handleError
      }}
    />
  );
};

export const PlayaMap: React.FC<PlayaMapProps> = ({ 
  isOpen = true,
  onClose,
  className = ''
}) => {
  // State hooks
  const [camps, setCamps] = useState<CampMarker[]>([]);
  const [filteredCamps, setFilteredCamps] = useState<CampMarker[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [centerOnUser, setCenterOnUser] = useState(false);
  const [imageLoaded, setImageLoaded] = useState<boolean>(false);
  const [imageFailed, setImageFailed] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedCamp, setSelectedCamp] = useState<CampMarker | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [mapKey, setMapKey] = useState<string>(`playa-map-${Date.now()}`);
  const [isInitialized, setIsInitialized] = useState(false);
  
  // References
  const isMounted = useRef(true);
  const mapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef<{[key: string]: LeafletMarker}>({});
  const drawerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isCleaningUp = useRef(false);

  // Playa Map boundaries
  const imageBounds: LatLngBoundsExpression = [
    [40.775, -119.215], // Southwest corner
    [40.8, -119.195]    // Northeast corner
  ];

  // Path to the playa map image. The SVG keeps demos stable without a large binary asset.
  const mapImageUrl = '/images/playa_map.svg';

  // Add backup image URL
  const fallbackMapImageUrl = '/images/playa_map_fallback.svg';

  // Cleanup hook - runs on unmount
  useEffect(() => {
    return () => {
      // Ensure all leaflet elements are removed from DOM when component unmounts
      isCleaningUp.current = true;
      if (typeof window !== 'undefined') {
        cleanupLeaflet();
      }
    };
  }, []);

  // Fix Leaflet marker icons when component mounts
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || !isInitialized) return;
    
    fixLeafletMarkerIcons();
    isMounted.current = true;
    
    return () => {
      isMounted.current = false;
    };
  }, [isOpen, isInitialized]);
  
  // Simple image loading effect to show loading state
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    
    // Set loading initially
    setIsLoading(true);
    
    // Simulate image loading check
    const timer = setTimeout(() => {
      if (isMounted.current) {
        setIsLoading(false);
      }
    }, 2000);
    
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Get user's geolocation
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    
    let watchId: number | null = null;
    
    const getLocation = () => {
      try {
        if (!navigator.geolocation) {
          console.log("Geolocation not supported, using default playa location");
          setUserLocation(PLAYA_CENTER);
          return;
        }
        
        // Set default location immediately to avoid waiting
        setUserLocation(PLAYA_CENTER);
        
        watchId = navigator.geolocation.watchPosition(
          (position) => {
            if (isMounted.current) {
              setUserLocation([position.coords.latitude, position.coords.longitude]);
            }
          },
          (_error) => {
            // Silently handle the error - don't log to console
            if (isMounted.current && !userLocation) {
              setUserLocation(PLAYA_CENTER);
            }
          },
          {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
          }
        );
      } catch (e) {
        // Silently handle the error - don't log to console
        if (isMounted.current) {
          setUserLocation(PLAYA_CENTER);
        }
      }
    };
    
    getLocation();
    
    // Cleanup function to clear the geolocation watch
    return () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [isOpen, userLocation]);

  // Inside PlayaMap component's useEffect, add a block to handle centering on user
  // Add this right after the geolocation effect
  useEffect(() => {
    if (centerOnUser && userLocation && mapRef.current) {
      centerOnLocation(mapRef.current, userLocation);
      // Reset centerOnUser
      setCenterOnUser(false);
    }
  }, [centerOnUser, userLocation]);

  // Fetch camp data when component is open
  useEffect(() => {
    if (!isOpen) return;
    
    setIsLoading(true);
    setError(null);
    
    const fetchCampData = async () => {
      try {
        const response = await fetch('/api/mapData?mapType=burningman');
        
        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (isMounted.current) {
          // Process camp data
          const campData = data.map((camp: any) => {
            // Ensure latitude and longitude are numbers
            const lat = typeof camp.latitude === 'string' ? parseFloat(camp.latitude) : camp.latitude;
            const lng = typeof camp.longitude === 'string' ? parseFloat(camp.longitude) : camp.longitude;
            
            return {
              id: camp.id || camp.uid || `camp-${Math.random().toString(36).substring(2, 9)}`,
              name: camp.name || 'Unnamed Camp',
              description: camp.description || 'No description available',
              latitude: lat || 40.786, // Default to playa center if missing
              longitude: lng || -119.206, // Default to playa center if missing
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
          }).filter((camp: CampMarker) => camp.name && camp.location_string);
          
          setCamps(campData);
          setFilteredCamps(campData);
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Error fetching camp data:', err);
        if (isMounted.current) {
          setError('Failed to load camp data. Please try again later.');
          setIsLoading(false);
        }
      }
    };
    
    fetchCampData();
  }, [isOpen]);

  // Filter camps based on search term and filter selection
  useEffect(() => {
    if (!camps.length) return;
    
    const applyFilters = () => {
      let filtered = [...camps];
      
      // Apply search term filter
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
          // Filter for time streets (e.g., 2:00, 3:15)
          filtered = filtered.filter(camp => {
            const match = camp.location_string.match(/\d+:\d+/);
            return match !== null;
          });
        } else {
          // Filter by specific street (A-L)
          filtered = filtered.filter(camp => 
            camp.playa_location?.frontage === filter.toUpperCase() ||
            camp.location_string.includes(` ${filter.toUpperCase()} `) ||
            camp.location_string.includes(`${filter.toUpperCase()} &`)
          );
        }
      }
      
      setFilteredCamps(filtered);
    };
    
    applyFilters();
  }, [camps, searchTerm, filter]);

  // Helper function to determine camp marker color based on playa location
  const getCampColor = (camp: any): string => {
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

  // Handle camp selection
  const handleCampSelect = useCallback((camp: CampMarker) => {
    setSelectedCamp(camp);
    setDrawerOpen(true);
    
    // Center map on selected camp
    if (mapRef.current) {
      mapRef.current.flyTo([camp.latitude, camp.longitude], 16, {
        animate: true,
        duration: 0.8
      });
    }
  }, []);

  // Handle search input
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  // Handle filter change
  const handleFilterChange = (newFilter: string) => {
    setFilter(newFilter);
  };

  // Drawer toggle handlers
  const toggleDrawer = () => {
    setDrawerOpen(prev => !prev);
  };

  // Get location string text for display
  const getLocationText = (camp: CampMarker) => {
    if (!camp.playa_location) return camp.location_string;
    
    const loc = camp.playa_location;
    return `${loc.frontage} & ${loc.intersection} ${loc.exact_location ? `(${loc.exact_location})` : ''}`;
  };

  // Center on user location
  const handleCenterOnUser = () => {
    setCenterOnUser(true);
    // Reset after 100ms to allow subsequent clicks
    setTimeout(() => setCenterOnUser(false), 100);
  };

  // Memoize filtered camps with marker colors
  const markedCamps = useMemo(() => {
    return filteredCamps.map(camp => ({
      ...camp,
      color: getCampColor(camp)
    }));
  }, [filteredCamps]);

  // Prevent rendering during cleanup
  if (isCleaningUp.current) {
    return null;
  }

  return (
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
      {isLoading && (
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
      {!isLoading && !error && (
        <MapContainer
          key={`playa-map-${mapKey}`}
          center={PLAYA_CENTER}
          zoom={DEFAULT_ZOOM}
          zoomControl={false}
          style={{ width: '100%', height: '100%' }}
          ref={(map) => {
            if (map) {
              mapRef.current = map;
              console.log('PlayaMap created', map);
              
              // Add handlers to detect when map is removed
              map.on('remove', () => {
                console.log('PlayaMap removed via Leaflet event');
              });
            }
          }}
        >
          {/* Zoom Controls */}
          <ZoomControl position="bottomright" />
          
          {/* Center on User Button */}
          <div className="center-on-user-button" onClick={handleCenterOnUser}>
            <button title="Center on my location">
              <svg viewBox="0 0 24 24" width="24" height="24">
                <path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z" />
              </svg>
            </button>
          </div>
          
          {/* Map Image Overlay */}
          {imageBounds && (
            <FixedMapImage
              primary={mapImageUrl}
              fallback={fallbackMapImageUrl}
              bounds={imageBounds}
              onLoad={() => setImageLoaded(true)}
              onFail={() => setImageFailed(true)}
            />
          )}
          
          {/* Fallback if image not loaded */}
          {imageFailed && <FallbackPlayaMap />}
          
          {/* Camp Markers */}
          {markedCamps.map((camp) => (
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
      
      {/* Basic styles */}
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
        
        .center-on-user-button {
          position: absolute;
          bottom: 100px;
          right: 10px;
          z-index: 1000;
          background: white;
          border-radius: 4px;
          box-shadow: 0 2px 5px rgba(0, 0, 0, 0.2);
          cursor: pointer;
        }
        
        .center-on-user-button button {
          background: none;
          border: none;
          padding: 8px;
          cursor: pointer;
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
        
        .spinner {
          border: 4px solid rgba(0, 0, 0, 0.1);
          width: 36px;
          height: 36px;
          border-radius: 50%;
          border-left-color: #007bff;
          animation: spin 1s linear infinite;
          margin-bottom: 10px;
        }
        
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};