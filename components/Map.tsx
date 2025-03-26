"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  MutableRefObject,
  useContext,
} from "react";
import maplibregl, { Marker as MapLibreMarker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./Map.css";
import { checkPermission, requestLocationPermission, getPermissionInstructions } from '../utils/permissions';
import { FaMapMarkerAlt, FaUser, FaTools, FaUsers, FaCamera, FaUserCircle } from 'react-icons/fa';
import { GlobalStateContext, Loobricate, GlobalState } from './GlobalStateContext';
import { Toggle } from './Toggle';
import dynamic from 'next/dynamic';
import 'leaflet/dist/leaflet.css';
import './PlayaMapGlobal.css';

// Import Leaflet types but not the actual library (which would cause SSR issues)
import type { LatLngBounds, LatLng, Icon, Marker as LeafletMarker, LatLngBoundsExpression, Map as LeafletMap } from 'leaflet';

// Child components with their prop types
import { VibeEntity } from "./VibeEntity";
import { OfferingProfile } from "./OfferingProfile";
import { MapOverlay } from "./MapOverlay";
import { AddVenueModal } from "./AddVenueModal";
import { LoobCache } from './LoobCache';
import { LoobricateProfile } from './LoobricateProfile';
import { SurveyModal } from './SurveyModal';
import { LoobricateVisual } from './LoobricateVisual';
import { PlayaMapManager } from './PlayaMapManager';

// Dynamically import PlayaMap to avoid SSR issues
const DynamicPlayaMap = dynamic(
  () => import('./PlayaMap').then((mod) => ({ 
    default: (props: any) => <mod.PlayaMap {...props} /> 
  })),
  { ssr: false }
);

// Types
export type VisualView = "Today";

export interface Node {
  id: string;
  lat: number;
  lon: number;
  label: string;     // e.g. "Berghain"
  type: string;      // e.g. "Venue", "Gear", etc.
  details: string;   // e.g. description or details
  contact?: string;   // e.g. "mailto:someone@example.com"
  visualType?: VisualView | string; // "Today" or other string values
  description?: string;
  photos?: string[];
  author?: {
    id: string;
    name: string;
  };
  metadata?: {
    createdAt: string;
    updatedAt: string;
  };
  createdAt?: string;  // Add these as optional
  updatedAt?: string;  // Add these as optional
  location?: string;
  pseudonym?: string;
  email?: string;
  phone?: string;
  tags?: string[];
  loobricates?: string[];
  isLoobricate?: boolean;
  members?: string[];
  dataType?: string;
  title?: string;    // Add title property
  profilePhoto?: string;
  profilePhotoPath?: string;
  coverPhoto?: string;
  coverPhotoPath?: string;
  photoUrls?: string[];
}

interface MapNode extends Node {
  isLoobricate?: boolean;
  dataType?: 'loobricate' | 'userEntry';
}

// Add these new interfaces after the existing Node interface
interface ClusterNode extends Node {
  children: Node[];
  clusterSize: number;
}

interface ProcessedNodes {
  loobricates: ClusterNode[];
  orphanedNodes: Node[];
}

// Berlin center (longitude, latitude)
const DEFAULT_LOCATION: [number, number] = [13.405, 52.52];
const MAP_PITCH = 75;
const INITIAL_ZOOM = 10;  // More zoomed out view

// Add these constants at the top level
const GEOLOCATION_OPTIONS = {
    enableHighAccuracy: true,
  timeout: 5000,
  maximumAge: 0, // Always get fresh position
};

// Add this type
type GeolocationPermissionState = 'prompt' | 'granted' | 'denied';

// Add this type at the top with other interfaces
interface LocationError {
  type: 'permission' | 'unavailable' | 'timeout';
  message: string;
  code?: number;
}

// Add this to your Map component's JSX return statement, before the closing div
const MAP_STYLE: maplibregl.StyleSpecification = {
  version: 8 as 8,  // Type assertion to literal type '8'
  sources: {
    "osm-tiles": {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    }
  },
  layers: [
    {
      id: "osm-tiles",
      type: "raster",
      source: "osm-tiles",
      minzoom: 0,
      maxzoom: 19,
    }
  ]
};

// Add this at the top with other constants
const INITIAL_MAP_STATE = {
  center: DEFAULT_LOCATION,
  zoom: INITIAL_ZOOM,
  pitch: 0, // Start with top-down view
  bearing: 0,
  maxBounds: [[-10, 35], [40, 65]] as [[number, number], [number, number]], // Type assertion for bounds
  minZoom: 4,
  maxZoom: 19,
  fadeDuration: 0
};

// Add this after the INITIAL_MAP_STATE declaration and before the smoothlyUpdatePosition function
const destroyMapAndCleanup = (map: maplibregl.Map | null): void => {
  if (!map) return;
  
  try {
    // First remove all markers from the map
    const markers = document.querySelectorAll('.maplibregl-marker');
    markers.forEach(marker => {
      if (marker.parentNode) {
        marker.parentNode.removeChild(marker);
      }
    });
    
    // Remove controls if the map still has a container
    try {
      const container = map.getContainer();
      container.querySelectorAll('.maplibregl-ctrl').forEach(ctrl => {
        if (ctrl.parentNode) {
          ctrl.parentNode.removeChild(ctrl);
        }
      });
    } catch (e) {
      // Container might already be gone
    }
    
    // Remove the map
    try {
      map.remove();
    } catch (e) {
      console.error('Error removing map:', e);
      // Manual cleanup if remove function fails
      try {
        const container = map.getContainer();
        if (container && container.parentNode) {
          container.innerHTML = '';
          container.classList.remove('maplibregl-map');
          container.parentNode.removeChild(container);
        }
      } catch (innerError) {
        console.error('Error during manual map cleanup:', innerError);
      }
    }
    
    // Remove any remaining map-related elements from the DOM
    document.querySelectorAll('.maplibregl-canary, .maplibregl-canvas-container').forEach(el => {
      if (el.parentNode) {
        el.parentNode.removeChild(el);
      }
    });
  } catch (e) {
    console.error('Error during map cleanup:', e);
  }
};

// Add this function to calculate smooth movement
const smoothlyUpdatePosition = (
  currentPos: [number, number],
  newPos: [number, number],
  map: maplibregl.Map,
  marker: maplibregl.Marker
) => {
  const start = currentPos;
  const end = newPos;
  const steps = 60; // 60fps for 1 second
  let step = 0;

  const animate = () => {
    step++;
    
    const progress = step / steps;
    const lat = start[1] + (end[1] - start[1]) * progress;
    const lng = start[0] + (end[0] - start[0]) * progress;
    
    marker.setLngLat([lng, lat]);
    
    if (map.getCenter().lng.toFixed(6) === lng.toFixed(6) && 
        map.getCenter().lat.toFixed(6) === lat.toFixed(6)) {
      map.setCenter([lng, lat]);
    }

    if (step < steps) {
      requestAnimationFrame(animate);
    }
  };

  animate();
};

// Add this helper function before the Map component
const processNodesIntoClusters = (nodes: MapNode[]): ProcessedNodes => {
  const loobricateMap = new globalThis.Map<string, ClusterNode>();
  const orphanedNodes: Node[] = [];

  // First pass: identify all loobricates
  nodes.filter(node => node.isLoobricate).forEach(loobricate => {
    loobricateMap.set(loobricate.id, {
      ...loobricate,
      children: [],
      clusterSize: 0
    });
  });

  // Second pass: associate other nodes with their loobricates
  nodes.filter(node => !node.isLoobricate).forEach(node => {
    if (node.loobricates && node.loobricates.length > 0) {
      // Find the first valid loobricate for this node
      const loobricate = node.loobricates.find(id => loobricateMap.has(id));
      if (loobricate) {
        const cluster = loobricateMap.get(loobricate);
        if (cluster) {
          cluster.children.push(node);
          cluster.clusterSize++;
        }
      } else {
        orphanedNodes.push(node);
      }
    } else {
      orphanedNodes.push(node);
    }
  });

  return {
    loobricates: Array.from(loobricateMap.values()),
    orphanedNodes
  };
};

// Update the calculateOrbitalPosition function to create a tighter, more organized cluster
const calculateOrbitalPosition = (
  center: [number, number],
  index: number,
  total: number,
  radius: number
): [number, number] => {
  // Calculate the number of rings needed based on total items
  const itemsPerRing = 6; // Maximum items in the outer ring
  const ringIndex = Math.floor(index / itemsPerRing);
  const itemsInThisRing = Math.min(itemsPerRing, total - ringIndex * itemsPerRing);
  const itemIndexInRing = index % itemsPerRing;
  
  // Calculate the angle for this item in its ring
  const angle = (itemIndexInRing / itemsInThisRing) * 2 * Math.PI;
  
  // Increase radius for outer rings
  const ringRadius = radius * (ringIndex + 1) * 0.5;
  
  // Calculate position with latitude correction
  const lon = center[0] + (ringRadius * Math.cos(angle)) / Math.cos(center[1] * Math.PI / 180);
  const lat = center[1] + ringRadius * Math.sin(angle);
  
  return [lon, lat];
};

// Add these utility functions at the top of the file, after the imports
const calculateCenterFromNodes = (nodes: MapNode[]): [number, number] => {
  if (nodes.length === 0) return DEFAULT_LOCATION;
  
  const validNodes = nodes.filter(node => node.lat && node.lon);
  if (validNodes.length === 0) return DEFAULT_LOCATION;

  const sum = validNodes.reduce((acc, node) => ({
    lat: acc.lat + node.lat,
    lon: acc.lon + node.lon
  }), { lat: 0, lon: 0 });

  return [
    sum.lon / validNodes.length,
    sum.lat / validNodes.length
  ];
};

const requestLocation = (): Promise<[number, number]> => {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation not supported'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve([position.coords.longitude, position.coords.latitude]);
      },
      (error) => {
        reject(error);
      },
      {
        enableHighAccuracy: true,
        timeout: 5000,
        maximumAge: 0
      }
    );
  });
};

// Add this interface for the Map component props
interface MapProps {
  onShowLoobricate?: (loobricate: any) => void;
}

// Add this function before the Map component
const getStableCoords = (index: number): [number, number] => {
  // Use a deterministic pattern based on index
  const angle = (index / 10) * Math.PI * 2;
  const radius = 0.1;
  return [
    13.405 + Math.cos(angle) * radius,
    52.52 + Math.sin(angle) * radius
  ];
};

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

// Dynamically import react-leaflet components (disable SSR)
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
      
      // For each container, attempt to get the map instance and remove it
      containers.forEach((container) => {
        try {
          if (container.parentNode) {
            container.innerHTML = '';
            container.classList.remove('leaflet-container');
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
    } catch (e) {
      console.error('Error during leaflet cleanup:', e);
    }
  }
};

export const Map: React.FC<MapProps> = ({ onShowLoobricate }) => {
  const globalState = useContext(GlobalStateContext);
  if (!globalState) throw new Error('Map must be used within a GlobalStateProvider');
  
  const state = globalState as GlobalState;
  
  // References
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any | null>(null);
  const isMountedRef = useRef(true);
  
  // State declarations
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
  
  // Load map data
  useEffect(() => {
    setIsMapLoading(true);
    
    async function fetchData() {
      try {
        const response = await fetch('/api/mapData?mapType=burningman');
        
        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (isMountedRef.current) {
          // Process camp data
          const campData = data.map((camp: any) => {
            const lat = typeof camp.latitude === 'string' ? parseFloat(camp.latitude) : camp.latitude;
            const lng = typeof camp.longitude === 'string' ? parseFloat(camp.longitude) : camp.longitude;
            
            return {
              id: camp.id || camp.uid || `camp-${Math.random().toString(36).substring(2, 9)}`,
              name: camp.name || 'Unnamed Camp',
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
          }).filter((camp: CampMarker) => camp.name && camp.location_string);
          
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
        {!isMapLoading && !error && (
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
        `}</style>
      </div>
    </div>
  );
};

export default Map;