"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  MutableRefObject,
  useContext,
} from "react";
import maplibregl, { Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./Map.css";
import { checkPermission, requestLocationPermission, getPermissionInstructions } from '../utils/permissions';
import { FaMapMarkerAlt, FaUser, FaTools, FaUsers, FaCamera, FaUserCircle } from 'react-icons/fa';
import { GlobalStateContext, Loobricate, GlobalState } from './GlobalStateContext';
import { Toggle } from './Toggle';
import dynamic from 'next/dynamic';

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

export const Map: React.FC<MapProps> = ({ onShowLoobricate }) => {
  const globalState = useContext(GlobalStateContext);
  if (!globalState) throw new Error('Map must be used within a GlobalStateProvider');
  
  const state = globalState as GlobalState;
  
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<{ [id: string]: maplibregl.Marker }>({});
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  // State declarations
  const [nodes, setNodes] = useState<MapNode[]>([]);
  const [currentLocation, setCurrentLocation] = useState<[number, number] | null>(null);
  const [previewNode, setPreviewNode] = useState<Node | null>(null);
  const [showPreviewPopup, setShowPreviewPopup] = useState(false);
  const [popupPosition, setPopupPosition] = useState<{ x: number; y: number } | null>(null);
  const [isMapLoading, setIsMapLoading] = useState(true);
  const [mapPitch, setMapPitch] = useState(0);
  
  // Profile states
  const [showOfferingProfile, setShowOfferingProfile] = useState(false);
  const [showLoobricateProfile, setShowLoobricateProfile] = useState(false);
  const [activeNode, setActiveNode] = useState<Node | null>(null);
  const [activeLoobricate, setActiveLoobricate] = useState<any>(null);

  // Venue profile logic
  const [showAddVenueModal, setShowAddVenueModal] = useState(false);

  // Sidebar logic
  const [sidebarActive, setSidebarActive] = useState(() => window.innerWidth > 768);

  // Add new state for selected type and loobricate
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [selectedLoobricate, setSelectedLoobricate] = useState<string | null>(null);

  // Add new state for survey modal
  const [showSurveyModal, setShowSurveyModal] = useState(false);

  // Add state for randomized nodes
  const [randomizedNodes, setRandomizedNodes] = useState<MapNode[]>([]);

  // Add state for Burning Man mode toggle
  const [isBurningManMode, setIsBurningManMode] = useState(false);

  const availableSurveys = [
    {
      id: 'survey-1',
      title: 'Community Feedback Survey',
      description: 'Help us improve the Loob platform',
      type: 'public' as const,
      duration: '10 min',
      reward: '50 LOOB',
      url: '/surveys/community-feedback'
    },
    {
      id: 'survey-2',
      title: 'Research Study',
      description: 'Participate in our latest research initiative',
      type: 'private' as const,
      duration: '15 min',
      reward: '100 LOOB',
      url: '/surveys/research-study'
    }
  ];

  // Add debug logging for photo data
  useEffect(() => {
    if (previewNode) {
      console.log("Preview node updated:", {
        id: previewNode.id,
        label: previewNode.label,
        profilePhoto: previewNode.profilePhoto,
        photoUrls: previewNode.photoUrls
      });
    }
  }, [previewNode]);

  /**
   * 1) On mount, fetch data from /api/mapData
   */
  useEffect(() => {
    let isMounted = true;

    async function fetchData() {
      try {
        const libraryResponse = await fetch("/api/mapData");

        if (!libraryResponse.ok) {
          throw new Error(`Error fetching data`);
        }

        const libraryData = await libraryResponse.json();

        if (!isMounted) return;

        // Process all nodes with stable coordinates first
        const allNodes = [
          ...libraryData.map((entry: any, index: number) => {
            const [lon, lat] = getStableCoords(index);
            return {
              id: entry.document_id || `stable-${index}`,
              lat,
              lon,
              label: entry.title ?? "Untitled Entry",
              type: entry.offeringType ?? "UserEntry",
              details: entry.description ?? "No description provided.",
              contact: entry.email ? `mailto:${entry.email}` : "No contact info",
              visualType: "Today",
              isLoobricate: false,
              location: entry.location,
              pseudonym: entry.pseudonym,
              email: entry.email,
              phone: entry.phone,
              tags: entry.tags,
              loobricates: entry.loobricates || [],
              dataType: entry.dataType,
              title: entry.title,
              profilePhoto: entry.profilePhoto,
              profilePhotoPath: entry.profilePhotoPath,
              coverPhoto: entry.coverPhoto,
              coverPhotoPath: entry.coverPhotoPath,
              photoUrls: entry.photoUrls || [],
            };
          }),
          ...state.connectedLoobricates
            .filter(loobricate => loobricate.name?.trim())
            .map((loobricate: Loobricate, index: number) => {
              if (!loobricate.name?.trim()) return null;
              const [lon, lat] = getStableCoords(libraryData.length + index);
              return {
                id: loobricate.id,
                lat,
                lon,
                label: loobricate.name,
                type: "Loobricate",
                details: loobricate.description || "No description provided.",
                contact: loobricate.email ? `mailto:${loobricate.email}` : "No contact info",
                visualType: "Today",
                isLoobricate: true,
                location: loobricate.address,
                members: loobricate.members || [],
                admins: loobricate.admins || [],
                tags: loobricate.tags || [],
                dataType: "Loobricate",
                title: loobricate.name,
                profilePhoto: loobricate.profilePhoto,
                profilePhotoPath: loobricate.profilePhotoPath,
                coverPhoto: loobricate.coverPhoto,
                coverPhotoPath: loobricate.coverPhotoPath,
                photoUrls: loobricate.photoUrls,
              };
            })
            .filter(Boolean)
        ];

        setNodes(allNodes);
      } catch (err) {
        console.error("Failed to fetch data:", err);
      }
    }

    fetchData();

    return () => {
      isMounted = false;
    };
  }, [state.connectedLoobricates]);

  // Add effect to randomize coordinates after initial render
  useEffect(() => {
    function getRandomCoordsNearBerlin(seed: number): [number, number] {
      // Use deterministic random based on seed
      const rng = (seed: number) => {
        const x = Math.sin(seed++) * 10000;
        return x - Math.floor(x);
      };
      
      const lon = 13.2 + rng(seed) * 0.5;
      const lat = 52.4 + rng(seed + 1) * 0.4;
      return [lon, lat];
    }

    // Use node.id or index for deterministic randomization
    const randomizedNodes = nodes.map((node, index) => ({
      ...node,
      ...getRandomCoordsNearBerlin(node.id ? parseInt(node.id.replace(/\D/g, '')) : index)
    }));

    setRandomizedNodes(randomizedNodes);
  }, [nodes]);

  /**
   * 2) Adjust sidebar on window resize
   */
  useEffect(() => {
    const handleResize = () => setSidebarActive(window.innerWidth > 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

 /**
 * 3) Map initialization — run once with initial nodes
 */
  const mapInstance = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstance.current) return;
    
    // Set a flag on window to let other components know a map is being initialized
    (window as any).mapInitInProgress = true;
    
    // Wait a small amount of time before initializing the map
    // This helps prevent race conditions with other map instances being destroyed
    setTimeout(() => {
      if (!mapContainerRef.current || mapInstance.current) {
        (window as any).mapInitInProgress = false;
        return;
      }
      
      // Check if there are any existing maplibre elements in the DOM
      const existingMapElements = document.querySelectorAll('.maplibregl-canvas');
      if (existingMapElements.length > 0) {
        console.log('Found existing maplibre elements, cleaning up first');
        existingMapElements.forEach(el => {
          if (el.parentNode) {
            // Check if parent exists and is an Element
            const parentElement = el.parentNode;
            const grandparentElement = parentElement.parentNode;
            if (grandparentElement && grandparentElement instanceof HTMLElement) {
              grandparentElement.innerHTML = '';
            }
          }
        });
      }

      const initialCenter = calculateCenterFromNodes(nodes);
      
      try {
        // Create a new map instance
        const map = new maplibregl.Map({
          container: mapContainerRef.current,
          ...INITIAL_MAP_STATE,
          style: MAP_STYLE,
          center: initialCenter,
          interactive: true,
          dragRotate: false,
          touchZoomRotate: true,
          dragPan: true,
          touchPitch: false,
          maxTileCacheSize: 50,
          preserveDrawingBuffer: false,
          attributionControl: false,
          antialias: true
        });
        
        // Store reference to map instance
        mapInstance.current = map;
    
        map.addControl(new maplibregl.NavigationControl({
          showCompass: false,
          showZoom: true,
          visualizePitch: false
        }), 'top-right');
    
        map.dragPan.enable();
        map.touchZoomRotate.enable();
    
        // Only start loading animation after map is created
        setIsMapLoading(true);
    
        map.once('load', () => {
          setIsMapLoading(false);
          startWatchingLocation(map);
        });
        
        // Store the time this map was created
        (window as any).mainMapCreatedAt = Date.now();
        (window as any).mapInitInProgress = false;
      } catch (error) {
        console.error("Error initializing map:", error);
        (window as any).mapInitInProgress = false;
        setIsMapLoading(false);
      }
    }, 150); // Slightly longer delay to ensure DOM is ready

    // Cleanup function to properly remove the map instance
    return () => {
      // Store timestamp when map was closed for coordination with other map components
      (window as any).MAIN_MAP_CLOSED_AT = Date.now();
      
      if (watchIdRef.current) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      
      // Clear markers
      Object.values(markersRef.current).forEach((marker) => {
        if (marker) {
          marker.remove();
        }
      });
      markersRef.current = {};
      
      // Clear user marker
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      
      // Use the improved cleanup function
      destroyMapAndCleanup(mapInstance.current);
      mapInstance.current = null;
    };
  }, []); // Empty dependency array since we're using refs

  // Update mapInstanceRef when mapInstance changes
  useEffect(() => {
    mapInstanceRef.current = mapInstance.current;
  }, [mapInstance.current]);

  // Use randomizedNodes instead of nodes for rendering markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !randomizedNodes.length) return;

    // Remove existing markers
    Object.values(markersRef.current).forEach((marker) => marker.remove());
    markersRef.current = {};

    // Process nodes into clusters using randomizedNodes instead of nodes
    const { loobricates, orphanedNodes } = processNodesIntoClusters(randomizedNodes);

    // Create markers for each cluster
    loobricates.forEach((cluster) => {
      // Create the main loobricate marker
      const markerEl = document.createElement("div");
      markerEl.className = `map-marker loobricate-cluster size-${Math.min(5, Math.ceil(cluster.clusterSize / 2))}`;

      // Create the main marker with proper anchoring and alignment
      const marker = new maplibregl.Marker({
        element: markerEl,
        anchor: 'center',
        pitchAlignment: 'map',
        rotationAlignment: 'map'
      })
        .setLngLat([cluster.lon, cluster.lat])
        .addTo(map);

      markersRef.current[cluster.id] = marker;

      // Add orbital markers for children
      if (cluster.children.length > 0) {
        const baseRadius = 0.0002; // Smaller fixed base radius for tighter clustering
        
        cluster.children.forEach((child, index) => {
          const childMarkerEl = document.createElement("div");
          childMarkerEl.className = `map-marker orbital-node ${child.type.toLowerCase()}`;
          
          // Calculate orbital position
          const [lon, lat] = calculateOrbitalPosition(
            [cluster.lon, cluster.lat],
            index,
            cluster.children.length,
            baseRadius
          );

          // Create child marker with proper anchoring and alignment
          const childMarker = new maplibregl.Marker({
            element: childMarkerEl,
            anchor: 'center',
            pitchAlignment: 'map',
            rotationAlignment: 'map'
          })
            .setLngLat([lon, lat])
            .addTo(map);

          markersRef.current[child.id] = childMarker;

          childMarkerEl.addEventListener("click", () => {
            selectNode(map, child);
          });
        });
      }

      markerEl.addEventListener("click", () => {
        selectNode(map, cluster);
      });
    });

    // Remove the updateMarkerPositions function as it's no longer needed
    // The markers will stay properly anchored to their geographic coordinates

    return () => {
      Object.values(markersRef.current).forEach((marker) => marker.remove());
      markersRef.current = {};
    };
  }, [randomizedNodes]);

  /**
   * 5) Geolocation logic
   */
  const startWatchingLocation = useCallback(async (map: maplibregl.Map) => {
    try {
      const [lon, lat] = await requestLocation();
      setCurrentLocation([lon, lat]);
      
      // Create or update user marker
      if (!userMarkerRef.current) {
        const el = document.createElement('div');
        el.className = 'user-location-marker';
        userMarkerRef.current = new maplibregl.Marker(el)
          .setLngLat([lon, lat])
          .addTo(map);
      } else {
        userMarkerRef.current.setLngLat([lon, lat]);
      }

      // Smooth movement to user location
      map.flyTo({
        center: [lon, lat],
        zoom: INITIAL_ZOOM,
        duration: 1000
      });

      // Start watching position
      watchIdRef.current = navigator.geolocation.watchPosition(
        ({ coords }) => {
          const newPos: [number, number] = [coords.longitude, coords.latitude];
          setCurrentLocation(newPos);
          if (userMarkerRef.current) {
            userMarkerRef.current.setLngLat(newPos);
          }
        },
        undefined,
        { enableHighAccuracy: true }
      );
    } catch (error) {
      // On error, center map on communities
      const centerPoint = calculateCenterFromNodes(nodes);
      map.flyTo({
        center: centerPoint,
        zoom: INITIAL_ZOOM - 1, // Slightly more zoomed out to show more context
        duration: 1000
      });
    }
  }, [nodes]);

  /**
   * 6) Node selection logic -> popup
   */
  const selectNode = useCallback((map: maplibregl.Map, node: Node) => {
    console.log("Selecting node:", {
      id: node.id,
      label: node.label,
      type: node.type,
      profilePhoto: node.profilePhoto,
      photoUrls: node.photoUrls,
      isLoobricate: node.isLoobricate
    });
    
    if (!node.lat || !node.lon) {
      console.warn("Node missing coordinates:", node);
      return;
    }

    // For loobricates, use a slightly different zoom level
    const zoomLevel = node.isLoobricate ? 13 : 14;

    // Ensure the map centers on the node
    map.easeTo({
      center: [node.lon, node.lat],
      zoom: zoomLevel,
      duration: 1000,
      essential: true
    });
  
    // Wait for the movement to finish before showing the popup
    map.once("moveend", () => {
      console.log("Map movement ended, showing popup with node data:", {
        profilePhoto: node.profilePhoto,
        photoUrls: node.photoUrls
      });
      setPreviewNode(node);
      setShowPreviewPopup(true);
  
      const screenPos = map.project([node.lon, node.lat]);
      const adjustedPos = adjustPopupPositionToScreen(screenPos, map);
      setPopupPosition(adjustedPos);
    });
  }, []);

  function adjustPopupPositionToScreen(
    screenPos: maplibregl.PointLike,
    map: maplibregl.Map
  ): { x: number; y: number } {
    if (!(screenPos instanceof maplibregl.Point)) {
      return { x: 0, y: 0 };
    }
    const { x, y } = screenPos;
    const bounds = map.getContainer().getBoundingClientRect();
    return {
      x: Math.min(Math.max(x, 50), bounds.width - 50),
      y: Math.min(Math.max(y - 30, 50), bounds.height - 50),
    };
  }

  /**
   * 7) Render sphere by visualType
   */
  const renderSphereForNode = (node: Node) => {
    if (node.isLoobricate) {
      return <LoobricateVisual 
        loobricate={node} 
        onSelect={() => handleShowOfferingProfile(node)}
      />;
    } else {
      return <VibeEntity entityId={node.id} />;
    }
  };

  /**
   * 8) Logic for AddVenueModal
   */
  const handleConfirmAddVenue = (venueName: string) => {
    if (!currentLocation) {
      setShowAddVenueModal(false);
      return;
    }
    const [lon, lat] = currentLocation;

    const newNode: MapNode = {
      id: `Node-${Date.now()}`,
      lat,
      lon,
      label: venueName,
      details: "User-created venue details.",
      contact: "mailto:info@usercreated.com",
      visualType: "Today",
      type: "Venue",
      location: "User-created location",
      pseudonym: "User-created pseudonym",
      email: "info@usercreated.com",
      phone: "123-456-7890",
      tags: ["User-created tag"],
      loobricates: ["User-created loobricate"],
      dataType: "userEntry",
      title: venueName,
      profilePhoto: undefined,
      photoUrls: [],
    };

    setNodes((prev) => [...prev, newNode]);
    setShowAddVenueModal(false);

    const map = mapInstanceRef.current;
    if (map) {
      map.flyTo({ center: [lon, lat], zoom: 14 });
    }
  };

  /**
   * 9) Show venue profile
   */
  const handleShowOfferingProfile = async (node: Node) => {
    if (node.isLoobricate) {
      // Find the full loobricate data from GlobalState
      const loobricate = state.connectedLoobricates.find(l => l.id === node.id);
      if (loobricate) {
        try {
          setShowPreviewPopup(false);
          // Fetch fresh data from the server
          const response = await fetch(`/api/loobricates/${loobricate.id}`);
          if (!response.ok) {
            throw new Error('Failed to fetch Loobricate data');
          }
          const freshData = await response.json();
          
          // Convert the fresh data to Loobricate type
          const loobricateData = {
            id: freshData._id || freshData.id,
            name: freshData.name,
            description: freshData.description || '',
            addressLine1: freshData.addressLine1,
            city: freshData.city,
            address: `${freshData.addressLine1}, ${freshData.city || 'Berlin'}`,
            adminUsername: freshData.adminUsername || '',
            tags: freshData.tags || [],
            type: (freshData.type || 'community') as 'community' | 'venue' | 'gear' | 'talent',
            members: freshData.members || [],
            admins: freshData.admins || [],
            email: freshData.email,
            location: freshData.location,
            latitude: freshData.latitude,
            longitude: freshData.longitude,
            profilePhoto: freshData.profilePhoto,
            profilePhotoPath: freshData.profilePhotoPath,
            coverPhoto: freshData.coverPhoto,
            coverPhotoPath: freshData.coverPhotoPath,
            dataType: 'loobricate' as const
          };
          
          // If onShowLoobricate is provided, use it to navigate to the LoobricateProfile view
          if (onShowLoobricate) {
            onShowLoobricate(loobricateData);
          } else {
            // Fallback to the old behavior
            state.setActiveLoobricate(loobricateData);
            setShowLoobricateProfile(true);
          }
        } catch (error) {
          console.error('Error fetching Loobricate details:', error);
          // Fallback to existing data if fetch fails
          if (onShowLoobricate) {
            onShowLoobricate(loobricate);
          } else {
            state.setActiveLoobricate(loobricate);
            setShowLoobricateProfile(true);
          }
        }
      }
    } else {
      setActiveNode(node);
      setShowOfferingProfile(true);
      setShowPreviewPopup(false);
    }
  };

  /**
   * 10) Sidebar toggle
   */
  const toggleSidebar = useCallback((active?: boolean) => {
    setSidebarActive(prev => {
      const newActive = active !== undefined ? active : !prev;
      if (newActive) {
        // Close all modals when opening sidebar
        setShowPreviewPopup(false);
        setShowOfferingProfile(false);
        setShowLoobricateProfile(false);
        setShowSurveyModal(false);
      }
      return newActive;
    });
  }, []);

  // Update the recenter button click handler
  const handleRecenter = () => {
    if (mapInstanceRef.current && currentLocation) {
      mapInstanceRef.current.flyTo({
        center: currentLocation,
        pitch: 60,
        bearing: 0,
        zoom: 18,
        duration: 1500,
        essential: true
      });
    }
  };

  // Add this function to show accuracy radius
  const updateAccuracyCircle = useCallback((map: maplibregl.Map, accuracy: number, position: [number, number]) => {
    // Implementation of updateAccuracyCircle
  }, []);

  // Add new function to filter and show PsyDAO trip kits
  const showPsyDAOTripKits = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Filter nodes to find PsyDAO trip kits
    const tripKits = nodes.filter(node => 
      node.type === 'gear' && 
      node.loobricates?.includes('PsyDAO') &&
      (node.title || node.label).includes('Trip Kit')
    );
    
    if (tripKits.length > 0) {
      // Center map on first trip kit
      const firstKit = tripKits[0];
      map.easeTo({
        center: [firstKit.lon, firstKit.lat],
        zoom: 14,
        duration: 1000,
        essential: true
      });
      
      // Set sidebar filter to show only gear
      setSidebarActive(true);
      // Note: You'll need to pass this state to MapSidebar
      setSelectedType('gear');
      setSelectedLoobricate('PsyDAO');
    }
  }, [nodes, setSidebarActive, setSelectedType, setSelectedLoobricate]);

  // Add handler for survey selection
  const handleSurveySelect = (survey: any) => {
    // Here you would typically navigate to the survey or open it in a new tab
    console.log('Selected survey:', survey);
    setShowSurveyModal(false);
  };

  // Add toggle handler
  const handleBurningManToggle = () => {
    // If toggling to BRC mode, ensure main map is cleaned up first
    if (!isBurningManMode) {
      // Clean up the main map before transitioning
      destroyMapAndCleanup(mapInstanceRef.current);
      mapInstanceRef.current = null;
      
      // Clear any other map-related state
      Object.values(markersRef.current).forEach((marker) => {
        if (marker) marker.remove();
      });
      markersRef.current = {};
      
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      
      // Force DOM garbage collection by setting innerHTML
      if (mapContainerRef.current) {
        mapContainerRef.current.innerHTML = '';
      }
      
      // Store timestamp when map was toggled for coordination
      (window as any).MAIN_MAP_CLOSED_AT = Date.now();
    } else {
      // If toggling back to the main map, ensure Playa map is cleaned up
      // PlayaMap will handle its own cleanup, but we'll add a short delay
      // before showing the main map again to give it time to clean up
      setTimeout(() => {
        setIsBurningManMode(false);
      }, 100);
      return;
    }
    
    // Toggle state after cleanup
    setIsBurningManMode(prev => !prev);
  };

  // Add useEffect for isMountedRef
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  return (
    <div className="map-container" data-testid="map-container">
      {/* Toggle button */}
      <div className="burning-man-toggle-container">
        <Toggle 
          enabled={isBurningManMode}
          label="BRC Mode"
          onChange={handleBurningManToggle}
        />
      </div>
      
      {/* Playa Map Button Container with absolute positioning */}
      <div className="playa-map-button-container">
        <PlayaMapManager />
      </div>
      
      {/* Conditionally render map based on toggle state */}
      {isBurningManMode ? (
        <DynamicPlayaMap 
          isOpen={true}
          onClose={() => setIsBurningManMode(false)}
        />
      ) : (
        <>
          <div ref={mapContainerRef} className="map-layer" />

          <MapOverlay
            nodes={nodes}
            overlayActive={sidebarActive}
            toggleOverlay={toggleSidebar}
            onNodeSelect={(node) => {
              const map = mapInstanceRef.current;
              if (map) {
                selectNode(map, node);
              }
            }}
            onMoreInfo={handleShowOfferingProfile}
            selectedType={selectedType}
            selectedLoobricate={selectedLoobricate}
          />

          {/* Map Controls */}
          <div className="map-controls">
            <div className="tilt-controller">
              <button
                className="tilt-button"
                onClick={() => {
                  const newPitch = Math.min(mapPitch + 10, 80);
                  setMapPitch(newPitch);
                  mapInstanceRef.current?.setPitch(newPitch);
                }}
                aria-label="Increase tilt"
              >
                ↑
              </button>
              <button
                className="tilt-button"
                onClick={() => {
                  const newPitch = Math.max(mapPitch - 10, 0);
                  setMapPitch(newPitch);
                  mapInstanceRef.current?.setPitch(newPitch);
                }}
                aria-label="Decrease tilt"
              >
                ↓
              </button>
            </div>

            <button
              className={`recenter-button ${
                currentLocation && 
                mapInstanceRef.current?.getCenter().toString() !== currentLocation.toString()
                ? 'not-centered' 
                : ''
              }`}
              onClick={handleRecenter}
              aria-label="Center on my location"
            >
              <div className="recenter-icon" />
            </button>
          </div>

          {isMapLoading && (
            <div className="map-loading-overlay">
              <div className="map-spinner" />
            </div>
          )}

          {showPreviewPopup && previewNode && popupPosition && (
            <div
              className="small-popup"
              style={{
                position: "absolute",
                top: popupPosition.y,
                left: popupPosition.x,
                zIndex: 2000,
              }}
            >
              <div className="small-popup-inner">
                <button
                  className="close-popup-btn"
                  onClick={() => setShowPreviewPopup(false)}
                  aria-label="Close preview popup"
                >
                  ×
                </button>
                <div className="sphere-preview">
                  {previewNode && renderSphereForNode(previewNode)}
                  <div className="popup-profile-photo">
                    {(() => {
                      // Debug log to show available image data
                      console.log('Preview node image data:', {
                        profilePhoto: previewNode.profilePhoto,
                        profilePhotoPath: previewNode.profilePhotoPath,
                        coverPhotoPath: previewNode.coverPhotoPath,
                        photoUrls: previewNode.photoUrls
                      });

                      // Check all possible image sources in priority order
                      const photoSrc = [
                        previewNode.profilePhoto, // Full URL if available
                        previewNode.profilePhotoPath 
                          ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos/${previewNode.profilePhotoPath}`
                          : null,
                        previewNode.coverPhotoPath 
                          ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos/${previewNode.coverPhotoPath}`
                          : null,
                        ...(previewNode.photoUrls || [])
                      ].find(url => url?.startsWith('http'));

                      console.log('Resolved photo URL:', photoSrc);

                      return photoSrc ? (
                        <img 
                          src={photoSrc} 
                          alt={`${previewNode.label} profile`}
                          loading="lazy"
                          className="profile-photo-img"
                          onError={(e) => {
                            console.error("Image load error:", e);
                            e.currentTarget.style.display = 'none';
                            e.currentTarget.parentElement?.classList.add("error");
                          }}
                          onLoad={() => console.log('Image loaded successfully')}
                        />
                      ) : (
                        <div className="popup-profile-photo-placeholder">
                          <FaUserCircle />
                        </div>
                      );
                    })()}
                  </div>
                </div>
                <div className="popup-title">
                  <h3>{previewNode.label}</h3>
                </div>
                <button
                  className="more-info-btn"
                  onClick={() => {
                    handleShowOfferingProfile(previewNode);
                    setShowPreviewPopup(false);
                  }}
                  aria-label="Show more info"
                >
                  More Info
                </button>
              </div>
            </div>
          )}

          {showOfferingProfile && activeNode && (
            <OfferingProfile
              offering={{
                _id: activeNode.id,
                title: activeNode.label,
                description: activeNode.details,
                offeringType: (activeNode.type.toLowerCase() as 'venue' | 'gear' | 'talent'),
                createdAt: activeNode.createdAt || new Date().toISOString(),
                location: activeNode.location ? {
                  address: activeNode.location,
                  coordinates: [activeNode.lon, activeNode.lat]
                } : undefined,
                pseudonym: activeNode.pseudonym,
                email: activeNode.email,
                phone: activeNode.phone,
                tags: activeNode.tags,
                images: activeNode.photoUrls || [],
                contact: {
                  whatsapp: undefined,
                  telegram: undefined
                }
              }}
              onClose={() => setShowOfferingProfile(false)}
            />
          )}

          {showLoobricateProfile && state.activeLoobricate && (
            <div className="modal-overlay visible">
              <LoobricateProfile
                loobricate={state.activeLoobricate}
                onClose={() => {
                  setShowLoobricateProfile(false);
                  state.setActiveLoobricate(null);
                }}
              />
            </div>
          )}

          {showAddVenueModal && (
            <AddVenueModal
              onClose={() => setShowAddVenueModal(false)}
              onConfirm={handleConfirmAddVenue}
            />
          )}

          <LoobCache
            currentLocation={currentLocation}
            onLoobFound={(amount) => {
              // Show celebration animation
              // Update user's LOOB balance
              console.log(`Found ${amount} LOOB!`);
            }}
          />

          <SurveyModal
            isOpen={showSurveyModal}
            onClose={() => setShowSurveyModal(false)}
            onSelect={handleSurveySelect}
            surveys={availableSurveys}
          />
        </>
      )}
    </div>
  );
};

export default Map;