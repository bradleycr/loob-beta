import React, { useMemo, useState, useEffect } from "react";
import { FaMapMarkerAlt, FaUser, FaTools, FaUsers } from "react-icons/fa";
import "./MapSidebar.css";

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
  const [searchQuery, setSearchQuery] = useState("");
  const [internalSelectedType, setInternalSelectedType] = useState<string>("");
  const [internalSelectedLoobricate, setInternalSelectedLoobricate] = useState<string>("");
  const [loobricates, setLoobricates] = useState<any[]>([]);

  // Use external or internal state
  const selectedType = externalSelectedType ?? internalSelectedType;
  const selectedLoobricate = externalSelectedLoobricate ?? internalSelectedLoobricate;

  // Fetch loobricates when sidebar is active
  useEffect(() => {
    const fetchLoobricates = async () => {
      try {
        const response = await fetch('/api/loobricates');
        if (response.ok) {
          const data = await response.json();
          setLoobricates(data);
        }
      } catch (error) {
        console.error('Error fetching loobricates:', error);
      }
    };

    if (sidebarActive) {
      fetchLoobricates();
    }
  }, [sidebarActive]);

  // Memoized filtered nodes based on selected loobricate and type
  const filteredNodes = useMemo(() => {
    return nodes.filter((node) => {
      // Match Loobricate selection
      const matchesLoobricate = !selectedLoobricate || 
        selectedLoobricate === "All" || 
        (node.loobricates && node.loobricates.includes(selectedLoobricate)) ||
        (node.isLoobricate && node.label === selectedLoobricate);

      // Match type selection
      const matchesType = !selectedType || 
        node.type.toLowerCase() === selectedType.toLowerCase();

      // Match search query
      const matchesSearch = node.label.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesLoobricate && matchesType && matchesSearch;
    });
  }, [nodes, searchQuery, selectedLoobricate, selectedType]);

  const handleNodeSelect = (node: Node) => {
    onNodeSelect(node);
    if (window.innerWidth <= 768) {
      toggleSidebar();
    }
  };

  const handleTypeSelection = (type: string) => {
    setInternalSelectedType(prevType => prevType === type ? "" : type);
  };

  const handleLoobricateChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedValue = e.target.value;
    setInternalSelectedLoobricate(selectedValue);

    // Find the loobricate node and trigger selection
    if (selectedValue && selectedValue !== "All") {
      const loobricateNode = nodes.find(node => 
        node.isLoobricate && node.label === selectedValue
      );
      if (loobricateNode) {
        onNodeSelect(loobricateNode);
      }
    }
  };

  return (
    <div className={`sidebar-container ${sidebarActive ? "active" : ""}`}>
      <button
        className="toggle-sidebar"
        onClick={toggleSidebar}
        aria-label="Open sidebar"
      />
      <div className={`sidebar-content`}>
        {/* Sticky header section */}
        <div className="sidebar-header">
          <button
            className="sidebar-close"
            onClick={toggleSidebar}
            aria-label="Close sidebar"
          >
            ×
          </button>
          
          <div className="search-by-container">
            <h3 className="search-by-title">Explore your Loobrary</h3>
            <select
              className="explore-dropdown"
              value={selectedLoobricate || ""}
              onChange={handleLoobricateChange}
            >
              <option value="">Select Loobricate</option>
              <option value="All">All Loobricates</option>
              {loobricates.map(loobricate => (
                <option key={loobricate.id} value={loobricate.name}>
                  {loobricate.name}
                </option>
              ))}
            </select>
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
          </div>

          <div className="search-input-container">
            <input
              type="text"
              className="sidebar-input"
              placeholder="Search for a venue, gear, artist..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Scrollable list */}
        <div className="sidebar-list">
          {filteredNodes.map((node) => (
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
          ))}
        </div>
      </div>
    </div>
  );
};

export default MapSidebar;