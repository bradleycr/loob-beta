'use client';

import React, { useMemo, useState, useCallback } from "react";
import { FaMapMarkerAlt, FaUser, FaTools } from "react-icons/fa";
import "./MapOverlay.css";

export interface Node {
  id: string;
  lat: number;
  lon: number;
  label: string;
  type: string;
  details: string;
  title?: string;
  description?: string;
  offeringType?: 'venue' | 'gear' | 'talent';
  dataType?: string;
  profilePhoto?: string;
  photos?: string[];
  createdAt?: string;
  contact?: string;
  location?: string;
  loobricates?: string[];
}

interface MapOverlayProps {
  nodes: Node[];
  onNodeSelect: (node: Node) => void;
  onMoreInfo: (node: Node) => Promise<void>;
  overlayActive: boolean;
  toggleOverlay: (active?: boolean) => void;
  selectedType?: string | null;
  selectedLoobricate?: string | null;
}

// Type constants
const OFFERING_TYPES = {
  VENUE: { label: "Venue", value: "venue", icon: FaMapMarkerAlt },
  TALENT: { label: "Talent", value: "talent", icon: FaUser },
  GEAR: { label: "Gear", value: "gear", icon: FaTools },
} as const;

/**
 * MapOverlay Component - A modern, responsive overlay for exploring map listings
 */
export const MapOverlay: React.FC<MapOverlayProps> = ({
  nodes,
  onNodeSelect,
  onMoreInfo,
  overlayActive,
  toggleOverlay,
  selectedType,
  selectedLoobricate,
}) => {
  const [searchQuery, setSearchQuery] = useState("");

  // Filter nodes based on search, type, and selected loobricate
  const filteredNodes = useMemo(() => {
    return nodes.filter(node => {
      // Include both user entries and loobricates
      if (node.dataType !== 'userEntry' && node.dataType !== 'loobricate') return false;

      // Search query matching (case-insensitive)
      if (searchQuery.trim()) {
        const searchTerms = searchQuery.toLowerCase().split(' ');
        const nodeText = `${node.title || ''} ${node.description || ''} ${node.details || ''} ${node.type || ''}`
          .toLowerCase();
        
        if (!searchTerms.every(term => nodeText.includes(term))) return false;
      }

      // Type filtering - only apply to userEntry nodes
      if (selectedType && selectedType !== 'all' && node.dataType === 'userEntry') {
        if (node.offeringType !== selectedType) return false;
      }

      // Loobricate filtering
      if (selectedLoobricate && node.dataType === 'userEntry') {
        if (!node.loobricates?.includes(selectedLoobricate)) return false;
      }

      return true;
    });
  }, [nodes, searchQuery, selectedType, selectedLoobricate]);

  // Handle search input
  const handleSearchInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  }, []);

  // Handle listing click
  const handleListingClick = useCallback((node: Node) => {
    onNodeSelect(node);
    onMoreInfo(node);
  }, [onNodeSelect, onMoreInfo]);

  return (
    <div className="map-overlay">
      <div className="map-overlay-header">
        <input
          type="text"
          className="search-input"
          placeholder="Search venues, gear, and talent..."
          value={searchQuery}
          onChange={handleSearchInput}
        />
        <div className="type-filters">
          {Object.entries(OFFERING_TYPES).map(([key, { label, value, icon: Icon }]) => (
            <button
              key={key}
              className={`type-filter ${selectedType === value ? 'active' : ''}`}
            >
              <Icon />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="map-overlay-content">
        {filteredNodes.length > 0 ? (
          <ul className="listing-items">
            {filteredNodes.map((node) => (
              <li 
                key={node.id}
                className="listing-item"
                onClick={() => handleListingClick(node)}
              >
                <div className="listing-image">
                  {node.profilePhoto ? (
                    <img src={node.profilePhoto} alt={node.title || node.label} />
                  ) : (
                    <div className="placeholder-image">
                      {OFFERING_TYPES[node.offeringType?.toUpperCase() as keyof typeof OFFERING_TYPES]?.icon({})}
                    </div>
                  )}
                </div>
                <div className="listing-details">
                  <h3 className="listing-title">{node.title || node.label}</h3>
                  <p className="listing-description">{node.description || node.details}</p>
                  <button className="listing-more-info">More Info</button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty-state">
            <p>No listings found</p>
          </div>
        )}
      </div>
    </div>
  );
};

