'use client';

import React, { useState } from 'react';
import './OfferingProfile.css';
import { Close, LocationOn, Email, Phone, WhatsApp, Telegram } from '@mui/icons-material';
import { IconButton } from '@mui/material';

interface Offering {
  _id: string;
  title: string;
  description: string;
  offeringType: 'venue' | 'gear' | 'talent';
  createdAt: string;
  location?: {
    address: string;
    coordinates: [number, number];
  };
  pseudonym?: string;
  email?: string;
  phone?: string;
  tags?: string[];
  status?: 'available' | 'checked_out' | 'maintenance' | 'reserved';
  images: string[];
  contact?: {
    whatsapp?: string;
    telegram?: string;
  };
}

interface OfferingProfileProps {
  offering: Offering;
  onClose: () => void;
}

export const OfferingProfile: React.FC<OfferingProfileProps> = ({ offering, onClose }) => {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [showContactInfo, setShowContactInfo] = useState(false);

  const handleThumbnailClick = (index: number) => {
    setCurrentImageIndex(index);
  };

  return (
    <div className="offering-profile-overlay" onClick={onClose}>
      <div className="offering-profile-container" onClick={e => e.stopPropagation()}>
        <div className="offering-header">
          <h1>{offering.title}</h1>
          <button className="close-button" onClick={onClose}>
            <Close />
          </button>
        </div>

        <div className="offering-content">
          <div className="content-left">
            <div className="image-gallery">
              {offering.images.length > 0 ? (
                <img
                  src={offering.images[currentImageIndex]}
                  alt={`${offering.title}`}
                  className="main-image"
                />
              ) : (
                <div className="no-image">No images available</div>
              )}
            </div>

            {offering.images.length > 1 && (
              <div className="thumbnails">
                {offering.images.map((image, index) => (
                  <div
                    key={index}
                    className={`thumbnail ${index === currentImageIndex ? 'active' : ''}`}
                    onClick={() => handleThumbnailClick(index)}
                  >
                    <img src={image} alt={`${offering.title} thumbnail ${index + 1}`} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="content-right">
            <div className="info-section">
              <div className="tags">
                <span className="tag">{offering.offeringType.toUpperCase()}</span>
                {offering.status && (
                  <span className={`status-badge ${offering.status}`}>
                    {offering.status.replace('_', ' ').toUpperCase()}
                  </span>
                )}
              </div>
              <p className="description">{offering.description}</p>
              <button className="contact-button" onClick={() => setShowContactInfo(true)}>
                Send Request
              </button>
            </div>

            {offering.location && (
              <div className="info-section">
                <h2>Location</h2>
                <div className="contact-item">
                  <LocationOn />
                  <span>{offering.location.address}</span>
                </div>
              </div>
            )}

            {(offering.email || offering.phone || offering.contact) && (
              <div className="info-section">
                <h2>Contact Information</h2>
                <div className="contact-info">
                  {offering.email && (
                    <div className="contact-item">
                      <Email />
                      <a href={`mailto:${offering.email}`}>{offering.email}</a>
                    </div>
                  )}
                  {offering.phone && (
                    <div className="contact-item">
                      <Phone />
                      <span>{offering.phone}</span>
                    </div>
                  )}
                  {offering.contact?.whatsapp && (
                    <div className="contact-item">
                      <WhatsApp />
                      <a href={`https://wa.me/${offering.contact.whatsapp}`} target="_blank" rel="noopener noreferrer">
                        WhatsApp
                      </a>
                    </div>
                  )}
                  {offering.contact?.telegram && (
                    <div className="contact-item">
                      <Telegram />
                      <a href={`https://t.me/${offering.contact.telegram}`} target="_blank" rel="noopener noreferrer">
                        Telegram
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}

            {offering.tags && offering.tags.length > 0 && (
              <div className="info-section">
                <h2>Tags</h2>
                <div className="tags">
                  {offering.tags.map((tag, index) => (
                    <span key={index} className="tag">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OfferingProfile;
