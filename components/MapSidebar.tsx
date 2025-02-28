import React, { useMemo, useState, useEffect, useCallback } from "react";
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

  return (
    <>
      {/* Render search bar outside sidebar */}
      <div className="search-bar-container">
        <div className="search-bar-header">
          <div className="search-input-container">
            <input
              type="text"
              className="sidebar-input"
              placeholder="Search your loobricates and offerings..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className={`sidebar-container ${sidebarActive ? "active" : ""}`}>
        <button
          className="toggle-sidebar"
          onClick={() => toggleSidebar(true)}
          aria-label="Open sidebar"
        />
        <div className={`sidebar-content`}>
          <div className="sidebar-header">
            <button
              className="sidebar-close"
              onClick={() => toggleSidebar(false)}
              aria-label="Close sidebar"
            >
              ×
            </button>
            
            <div className="search-by-container">
              <h3 className="search-by-title">Your Loobricates</h3>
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
          </div>

          <div className="sidebar-list">
            {filteredNodes.length > 0 ? (
              filteredNodes.map((node) => (
                <div
                  key={node.id}
                  className="sidebar-item"
                  onClick={() => handleNodeSelect(node)}
                  style={{ cursor: "pointer" }}
                >
                  <div className="sidebar-item-content">
                    <div className="sidebar-item-title">{node.label}</div>
                    <div className="sidebar-item-description">{node.details}</div>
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

