import React, { useMemo, useState, useEffect, useCallback, useRef } from "react";
import { FaMapMarkerAlt, FaUser, FaTools, FaUsers } from "react-icons/fa";
import "./MapSidebar.css";
import { useGlobalState } from './GlobalStateContext';
import { useModal } from './ModalContext';

/**
 * Interface representing a node item in the map.
 */
export type VisualView = "Today";

export interface Node {
  id: string;
  lat: number;
  lon: number;
  label: string;
  type: string;
  details: string;
  contact: string;
  visualType: VisualView;
  loobricate?: string;
  loobricates?: string[];
  isLoobricate?: boolean;
  members?: string[];
  admins?: string[];
  profilePhoto?: string;
  profilePhotoPath?: string;
  coverPhoto?: string;
  coverPhotoPath?: string;
  title?: string;
  createdAt?: string;
}

/**
 * Props interface for the MapSidebar component.
 */
interface MapSidebarProps {
  nodes: Node[];
  onNodeSelect: (node: Node) => void;
  onMoreInfo: (node: Node) => void;
  sidebarActive: boolean;
  toggleSidebar: (active?: boolean) => void;
  selectedType?: string | null;
  selectedLoobricate?: string | null;
}

// Add type constants at the top of the file
const NODE_TYPES = {
  VENUE: "Venue",
  TALENT: "Talent",
  GEAR: "Gear",
  LOOBRICATE: "Loobricate"
} as const;

/**
 * MapSidebar Component
 */
export const MapSidebar: React.FC<MapSidebarProps> = ({
  nodes,
  onNodeSelect,
  onMoreInfo,
  sidebarActive,
  toggleSidebar,
  selectedType: externalSelectedType,
  selectedLoobricate: externalSelectedLoobricate,
}) => {
  const { connectedLoobricates, userId, setActiveLoobricate, setView } = useGlobalState();
  const { setActiveOffering, setIsOfferingModalOpen } = useModal();
  const [searchQuery, setSearchQuery] = useState("");
  const [internalSelectedType, setInternalSelectedType] = useState<string>("");
  const [internalSelectedLoobricate, setInternalSelectedLoobricate] = useState<string>("");

  // Use external or internal state with useMemo to prevent unnecessary recalculations
  const selectedType = useMemo(() => 
    externalSelectedType ?? internalSelectedType
  , [externalSelectedType, internalSelectedType]);

  const selectedLoobricate = useMemo(() => 
    externalSelectedLoobricate ?? internalSelectedLoobricate
  , [externalSelectedLoobricate, internalSelectedLoobricate]);

  // Memoize connected loobricate data structures
  const connectedLoobricateIds = useMemo(() => 
    new Set(connectedLoobricates.map(l => l.id))
  , [connectedLoobricates]);

  const connectedLoobricateNames = useMemo(() => 
    new Set(connectedLoobricates.map(l => l.name))
  , [connectedLoobricates]);

  // Memoize handlers to prevent unnecessary re-renders
  const handleTypeSelection = useCallback((type: string) => {
    setInternalSelectedType(prevType => prevType === type ? "" : type);
  }, []);

  const handleNodeSelect = useCallback((node: Node) => {
    onNodeSelect(node);
    // Always close sidebar on selection regardless of screen size
    toggleSidebar(false);
  }, [onNodeSelect, toggleSidebar]);

  const handleLoobricateChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedValue = e.target.value;
    setInternalSelectedLoobricate(selectedValue);

    if (selectedValue && selectedValue !== "All") {
      const loobricateNode = nodes.find(node => 
        node.isLoobricate && node.label === selectedValue
      );
      if (loobricateNode) {
        onNodeSelect(loobricateNode);
        // Close sidebar when selecting a loobricate from dropdown
        toggleSidebar(false);
      }
    }
  }, [nodes, onNodeSelect, toggleSidebar]);

  // Memoize the type selection icons to prevent unnecessary re-renders
  const typeSelectionIcons = useMemo(() => (
    <div className="search-by-icons">
      {[NODE_TYPES.VENUE, NODE_TYPES.TALENT, NODE_TYPES.GEAR].map((type) => (
        <div
          key={type}
          className={`search-icon ${selectedType === type ? "active" : ""}`}
          onClick={() => handleTypeSelection(type)}
          aria-label={type}
        >
          {type === NODE_TYPES.VENUE ? (
            <FaMapMarkerAlt className="icon" />
          ) : type === NODE_TYPES.TALENT ? (
            <FaUser className="icon" />
          ) : (
            <FaTools className="icon" />
          )}
          <span>{type}</span>
        </div>
      ))}
    </div>
  ), [selectedType, handleTypeSelection]);

  // Memoize filtered nodes calculation
  const filteredNodes = useMemo(() => {
    if (!userId) return [];

    // First filter out loobricate nodes - we never want to show these in the list
    const userEntries = nodes.filter(node => !node.isLoobricate);

    return userEntries.filter((node) => {
      // Skip nodes without proper data
      if (!node.type) return false;

      // Handle search query first
      if (searchQuery) {
        const searchLower = searchQuery.toLowerCase();
        const matchesSearch = (
          node.label?.toLowerCase().includes(searchLower) ||
          node.title?.toLowerCase().includes(searchLower)
        );
        if (!matchesSearch) return false;
      }

      // Handle loobricate filtering
      if (selectedLoobricate && selectedLoobricate !== "All") {
        const selectedLoobricateId = connectedLoobricates.find(
          l => l.name === selectedLoobricate
        )?.id;
        if (!selectedLoobricateId || !node.loobricates?.includes(selectedLoobricateId)) {
          return false;
        }
      }

      // Handle type filtering
      if (selectedType) {
        return node.type.toLowerCase() === selectedType.toLowerCase();
      }

      // If no filters are applied, show all user entries that belong to connected loobricates
      return node.loobricates?.some(id => connectedLoobricateIds.has(id)) ?? false;
    });
  }, [nodes, searchQuery, selectedLoobricate, selectedType, connectedLoobricates, connectedLoobricateIds, userId]);

  const handleMoreInfo = (node: Node) => {
    if (node.isLoobricate) {
      // Convert node to Loobricate type and navigate
      const loobricate = {
        id: node.id,
        name: node.label,
        description: node.details,
        type: node.type.toLowerCase() as 'community' | 'venue' | 'gear' | 'talent',
        address: node.contact,
        dataType: 'loobricate' as const,
        members: node.members || [],
        admins: node.admins || [],
        tags: [],
        adminUsername: '',
        profilePhoto: node.profilePhoto,
        profilePhotoPath: node.profilePhotoPath,
        coverPhoto: node.coverPhoto,
        coverPhotoPath: node.coverPhotoPath
      };
      setActiveLoobricate(loobricate);
      setView('LoobricateProfile');
      toggleSidebar(false);
    } else {
      // Show OfferingProfile modal
      const offering = {
        _id: node.id,
        title: node.title || node.label,
        description: node.details,
        offeringType: node.type.toLowerCase() as 'venue' | 'gear' | 'talent',
        images: node.profilePhoto ? [node.profilePhoto] : [],
        location: node.lat && node.lon ? {
          address: node.contact,
          coordinates: [node.lat, node.lon] as [number, number]
        } : undefined,
        createdAt: node.createdAt || new Date().toISOString()
      };
      setActiveOffering(offering);
      setIsOfferingModalOpen(true);
      toggleSidebar(false);
    }
  };

  // Add new refs and state for bottom sheet behavior
  const sheetRef = useRef<HTMLDivElement>(null);
  const startY = useRef<number>(0);
  const currentY = useRef<number>(0);
  const [isDragging, setIsDragging] = useState(false);
  const [sheetHeight, setSheetHeight] = useState<'minimal' | 'partial' | 'full'>('minimal');

  // Touch event handlers for bottom sheet
  const handleTouchStart = (e: React.TouchEvent) => {
    startY.current = e.touches[0].clientY;
    currentY.current = e.touches[0].clientY;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || !sheetRef.current) return;
    
    const deltaY = e.touches[0].clientY - currentY.current;
    currentY.current = e.touches[0].clientY;
    
    const sheet = sheetRef.current;
    const newHeight = window.innerHeight - currentY.current;
    
    // Calculate height percentage
    const heightPercentage = (newHeight / window.innerHeight) * 100;
    
    // Update sheet height state based on percentage
    if (heightPercentage < 25) {
      setSheetHeight('minimal');
    } else if (heightPercentage < 75) {
      setSheetHeight('partial');
    } else {
      setSheetHeight('full');
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    
    // Snap to nearest position
    if (sheetHeight === 'minimal') {
      toggleSidebar(false);
    }
  };

  return (
    <>
      {/* Floating search bar */}
      <div className="floating-search-bar">
        <input
          type="text"
          className="search-input"
          placeholder="Search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Bottom sheet */}
      <div 
        ref={sheetRef}
        className={`bottom-sheet ${sidebarActive ? "active" : ""} ${sheetHeight} ${isDragging ? "dragging" : ""}`}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Pull indicator */}
        <div className="pull-indicator">
          <div className="pull-indicator-bar" />
        </div>

        <div className="bottom-sheet-content">
          <div className="search-by-container">
            <select
              className="explore-dropdown"
              value={selectedLoobricate || ""}
              onChange={handleLoobricateChange}
            >
              <option key="select-default" value="">Select Loobricate</option>
              <option key="select-all" value="All">All My Loobricates</option>
              {connectedLoobricates
                .filter(loobricate => loobricate.name?.trim())
                .map((loobricate, index) => (
                  <option key={`loobricate-${loobricate.id || index}`} value={loobricate.name}>
                    {loobricate.name || 'Unnamed Loobricate'}
                  </option>
                ))}
            </select>
            {typeSelectionIcons}
          </div>

          <div className="bottom-sheet-list">
            {filteredNodes.length > 0 ? (
              filteredNodes.map((node) => (
                <div
                  key={node.id}
                  className="list-item"
                  onClick={() => handleNodeSelect(node)}
                >
                  <div className="list-item-content">
                    <div className="list-item-title">{node.label}</div>
                    <div className="list-item-description">{node.details}</div>
                  </div>
                  <button
                    className="more-info-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMoreInfo(node);
                    }}
                  >
                    More Info
                  </button>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <p>No items found in your loobricates</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

