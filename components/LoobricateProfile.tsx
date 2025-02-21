'use client';

import React, { useState } from 'react';
import './LoobricateProfile.css';
import VibeEntity from './VibeEntity';
import type { LoobricateData } from '../types/loobricate';
import LoobricateAdminPanel from './LoobricateAdminPanel';
import { FaLock, FaUserCircle, FaTimes, FaImage, FaCamera } from 'react-icons/fa';
import { useGlobalState } from './GlobalStateContext';
import { uploadImage } from '../lib/supabase/client';

interface LoobricateProfileProps {
  loobricate: LoobricateData;
  onClose: () => void;
  isAdmin?: boolean;
  onUpdate?: (updatedLoobricate: LoobricateData) => void;
}

const LoobricateProfile: React.FC<LoobricateProfileProps> = ({
  loobricate,
  onClose,
  isAdmin = false,
  onUpdate
}) => {
  const [showLoginForm, setShowLoginForm] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [currentLoobricate, setCurrentLoobricate] = useState(loobricate);
  const [isUpdating, setIsUpdating] = useState(false);
  const [showVibeComparison, setShowVibeComparison] = useState(false);
  const { userId } = useGlobalState();
  const [isUploading, setIsUploading] = React.useState(false);
  const [error, setError] = React.useState('');
  const profileInputRef = React.useRef<HTMLInputElement>(null);
  const coverInputRef = React.useRef<HTMLInputElement>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);

    try {
      const response = await fetch('/api/auth/loobricate-login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username,
          password
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setShowLoginForm(false);
        setShowAdminPanel(true);
        setUsername('');
        setPassword('');
        // Update current loobricate with latest data
        setCurrentLoobricate(data.loobricate);
      } else {
        setLoginError(data.details || data.error || 'Invalid credentials');
      }
    } catch (error) {
      console.error('Login error:', error);
      setLoginError('Failed to login. Please try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleUpdate = async (updatedLoobricate: LoobricateData) => {
    setIsUpdating(true);
    try {
      const response = await fetch(`/api/loobricates/${updatedLoobricate._id}`, {
        method: 'GET'
      });
      
      if (!response.ok) {
        throw new Error('Failed to verify loobricate update');
      }
      
      const verifiedData = await response.json();
      setCurrentLoobricate(verifiedData);
      if (onUpdate) {
        onUpdate(verifiedData);
      }
      setShowAdminPanel(false);
    } catch (error) {
      console.error('Error verifying loobricate update:', error);
      setLoginError('Failed to verify changes. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAdminPanelClose = () => {
    if (isUpdating) return;
    setShowAdminPanel(false);
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'profile' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      if (!file.type.startsWith('image/')) {
        setError('Please upload an image file');
        return;
      }

      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        setError('Image size should be less than 5MB');
        return;
      }

      setIsUploading(true);
      setError('');

      const { url, path } = await uploadImage(
        file,
        'entry-photos',
        type === 'profile' ? 'profiles' : 'covers',
        userId
      );

      const updateField = type === 'profile' ? {
        profilePhoto: url,
        profilePhotoPath: path
      } : {
        coverPhoto: url,
        coverPhotoPath: path
      };

      const response = await fetch(`/api/loobricates/${loobricate._id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updateField),
      });

      if (!response.ok) {
        throw new Error(`Failed to update ${type} photo`);
      }

      const updatedLoobricate = await response.json();
      setCurrentLoobricate(updatedLoobricate);
      if (onUpdate) {
        onUpdate(updatedLoobricate);
      }
    } catch (error) {
      console.error('Error uploading photo:', error);
      setError(error instanceof Error ? error.message : `Failed to upload ${type} photo`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleProfilePhotoClick = () => {
    if (isAdmin && !isUploading) {
      profileInputRef.current?.click();
    }
  };

  const handleCoverPhotoClick = () => {
    if (isAdmin && !isUploading) {
      coverInputRef.current?.click();
    }
  };

  return (
    <div className="add-entry-container">
      {showAdminPanel ? (
        <LoobricateAdminPanel
          loobricateId={currentLoobricate._id}
          onClose={handleAdminPanelClose}
          onUpdate={handleUpdate}
          onViewProfile={() => setShowAdminPanel(false)}
        />
      ) : showLoginForm ? (
        <div className="login-form-container">
          <div className="form-header">
            <h2>Admin Login</h2>
            <button 
              className="close-button" 
              onClick={() => {
                setShowLoginForm(false);
                setLoginError('');
                setUsername('');
                setPassword('');
              }}
            >
              ×
            </button>
          </div>
          <div className="login-form-subtitle">
            {currentLoobricate.name}
          </div>
          <form onSubmit={handleLogin} className="login-form">
            <div className="input-group">
              <FaUserCircle className="input-icon" />
              <input
                type="text"
                placeholder="Admin Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="form-input with-icon"
                required
              />
            </div>
            <div className="input-group">
              <FaLock className="input-icon" />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="form-input with-icon"
                required
              />
            </div>
            {loginError && (
              <div className="error-container">
                <p className="error-message">{loginError}</p>
              </div>
            )}
            <button 
              type="submit" 
              className="submit-button"
              disabled={isLoggingIn}
            >
              {isLoggingIn ? 'Logging in...' : 'Login'}
            </button>
          </form>
        </div>
      ) : (
        <div className="loobricate-profile-container">
          <button className="close-button" onClick={onClose}>
            <FaTimes />
          </button>

          <div className="cover-photo-section">
            {currentLoobricate.coverPhoto ? (
              <img 
                src={currentLoobricate.coverPhoto} 
                alt={`${currentLoobricate.name} cover`}
                className="cover-photo"
              />
            ) : (
              <div className="cover-photo-placeholder">
                <FaImage />
              </div>
            )}
            {isAdmin && (
              <>
                <div className="cover-photo-overlay" onClick={handleCoverPhotoClick}>
                  <button className="edit-photo-button">
                    <FaCamera />
                    {isUploading ? 'Uploading...' : 'Edit'}
                  </button>
                </div>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload(e, 'cover')}
                  style={{ display: 'none' }}
                />
              </>
            )}
            
            <div className="profile-photo-wrapper">
              <div className="profile-photo">
                {currentLoobricate.profilePhoto ? (
                  <img 
                    src={currentLoobricate.profilePhoto} 
                    alt={`${currentLoobricate.name} profile`}
                    className="profile-photo-img"
                    loading="lazy"
                  />
                ) : (
                  <div className="profile-photo-placeholder">
                    <FaUserCircle />
                  </div>
                )}
                {isAdmin && (
                  <>
                    <div className="profile-photo-overlay" onClick={handleProfilePhotoClick}>
                      <button className="edit-photo-button">
                        <FaCamera />
                        {isUploading ? 'Uploading...' : 'Edit'}
                      </button>
                    </div>
                    <input
                      ref={profileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhotoUpload(e, 'profile')}
                      style={{ display: 'none' }}
                    />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="main-content">
            <div className="loobricate-header">
              <h2>{currentLoobricate.name}</h2>
              <p className="description">{currentLoobricate.description}</p>
            </div>

            {error && <div className="error-message">{error}</div>}

            <div className="visualization-section">
              {showVibeComparison ? (
                <div className="comparison-mode">
                  <div className="vibe-display">
                    <span className="vibe-label">Loobricate Vibe</span>
                    <div className="vibe-entity-wrapper">
                      <VibeEntity 
                        entityId={currentLoobricate._id}
                        className="loobricate-vibe-entity"
                        onStateUpdate={async (state) => {
                          try {
                            await fetch('/api/vibe_entities', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ id: currentLoobricate._id, state })
                            });
                          } catch (error) {
                            console.error('Failed to update vibe state:', error);
                          }
                        }}
                      />
                    </div>
                  </div>
                  <div className="vibe-display">
                    <span className="vibe-label">Your Vibe</span>
                    <div className="vibe-entity-wrapper">
                      <VibeEntity 
                        entityId={userId || 'default'}
                        className="user-vibe-entity"
                        onStateUpdate={async (state) => {
                          try {
                            await fetch('/api/vibe_entities', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ id: userId, state })
                            });
                          } catch (error) {
                            console.error('Failed to update vibe state:', error);
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="vibe-display">
                  <span className="vibe-label">Loobricate Vibe</span>
                  <div className="vibe-entity-wrapper">
                    <VibeEntity 
                      entityId={currentLoobricate._id}
                      className="loobricate-vibe-entity"
                      onStateUpdate={async (state) => {
                        try {
                          await fetch('/api/vibe_entities', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ id: currentLoobricate._id, state })
                          });
                        } catch (error) {
                          console.error('Failed to update vibe state:', error);
                        }
                      }}
                    />
                  </div>
                </div>
              )}
              <button 
                className="compare-button"
                onClick={() => setShowVibeComparison(!showVibeComparison)}
              >
                {showVibeComparison ? 'Hide Comparison' : 'Compare Your Vibe'}
              </button>
            </div>

            <div className="loobricate-info">
              <div className="info-section">
                <span className="label">Members</span>
                <span className="value">{currentLoobricate.members.length}</span>
              </div>

              {currentLoobricate.tags && currentLoobricate.tags.length > 0 && (
                <div className="info-section">
                  <div className="tags-display">
                    {currentLoobricate.tags.map((tag, index) => (
                      <span key={`${tag}-${index}`} className="tag">{tag}</span>
                    ))}
                  </div>
                </div>
              )}

              {currentLoobricate.addressLine1 && (
                <div className="info-section">
                  <p className="location">
                    {currentLoobricate.addressLine1}
                    {currentLoobricate.city && <>, {currentLoobricate.city}</>}
                  </p>
                </div>
              )}
            </div>

            <div className="admin-login-section">
              <button
                className="admin-login-button"
                onClick={() => setShowLoginForm(true)}
                disabled={isUpdating}
              >
                {isUpdating ? 'Updating...' : 'Admin Login'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LoobricateProfile; 