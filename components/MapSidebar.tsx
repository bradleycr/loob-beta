import React, { useMemo, useState, useEffect, useCallback } from "react";
import { FaMapMarkerAlt, FaUser, FaTools, FaUsers } from "react-icons/fa";
import "./MapSidebar.css";
import { useGlobalState } from './GlobalStateContext';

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
}

/**
 * Props interface for the MapSidebar component.
 */
interface MapSidebarProps {
  nodes: Node[];
  onNodeSelect: (node: Node) => void;
  onMoreInfo: (node: Node) => void;
  sidebarActive: boolean;
  toggleSidebar: () => void;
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
const MapSidebar: React.FC<MapSidebarProps> = ({
  nodes,
  onNodeSelect,
  onMoreInfo,
  sidebarActive,
  toggleSidebar,
  selectedType: externalSelectedType,
  selectedLoobricate: externalSelectedLoobricate,
}) => {
  const { connectedLoobricates, userId } = useGlobalState();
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
    if (window.innerWidth <= 768) {
      toggleSidebar();
    }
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
      }
    }
  }, [nodes, onNodeSelect]);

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

    return nodes.filter((node) => {
      // Skip nodes without proper data
      if (!node.type && !node.isLoobricate) return false;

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
        if (node.isLoobricate) {
          // For loobricate nodes, check if it matches the selected loobricate
          return node.label === selectedLoobricate;
        } else {
          // For non-loobricate nodes, check if they belong to the selected loobricate
          const selectedLoobricateId = connectedLoobricates.find(
            l => l.name === selectedLoobricate
          )?.id;
          if (!selectedLoobricateId || !node.loobricates?.includes(selectedLoobricateId)) {
            return false;
          }
        }
      }

      // Handle type filtering
      if (selectedType) {
        if (node.isLoobricate) return false; // Don't show loobricates when type is selected
        return node.type.toLowerCase() === selectedType.toLowerCase();
      }

      // If no filters are applied, show all nodes that belong to connected loobricates
      if (node.isLoobricate) {
        return connectedLoobricateNames.has(node.label);
      } else {
        return node.loobricates?.some(id => connectedLoobricateIds.has(id)) ?? false;
      }
    });
  }, [nodes, searchQuery, selectedLoobricate, selectedType, connectedLoobricates, connectedLoobricateNames, connectedLoobricateIds, userId]);

  return (
    <div className={`sidebar-container ${sidebarActive ? "active" : ""}`}>
      <button
        className="toggle-sidebar"
        onClick={toggleSidebar}
        aria-label="Open sidebar"
      />
      <div className={`sidebar-content`}>
        <div className="sidebar-header">
          <button
            className="sidebar-close"
            onClick={toggleSidebar}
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
              <option key="default" value="">Select Loobricate</option>
              <option key="all" value="All">All My Loobricates</option>
              {connectedLoobricates.map(loobricate => (
                <option key={loobricate.id} value={loobricate.name}>
                  {loobricate.name}
                </option>
              ))}
            </select>
            {typeSelectionIcons}
          </div>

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
                    onMoreInfo(node);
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
  );
};

export default MapSidebar;