import React, { useState, useEffect } from 'react';
import { uploadImage } from '../lib/supabase/client';
import { useGlobalState } from './GlobalStateContext';
import './EditEntryModal.css';

interface Entry {
  id: string;
  title: string;
  description: string;
  offeringType: string;
  photos: string[];
  createdAt: string;
  status: string;
  loobricateId: string;
  createdBy: string;
  creatorPseudonym: string;
  location?: string | { lat: number; lon: number };
}

interface EditEntryModalProps {
  entry: Entry;
  onClose: () => void;
  onSubmit: (updatedEntry: Entry) => void;
  isUpdating: boolean;
}

export const EditEntryModal: React.FC<EditEntryModalProps> = ({ 
  entry, 
  onClose, 
  onSubmit,
  isUpdating 
}) => {
  const { userId } = useGlobalState();
  const [formData, setFormData] = useState(entry);
  const [isUploading, setIsUploading] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    console.log('EditEntryModal mounted with entry:', entry);
    // Slight delay to ensure mount animation works
    const timer = setTimeout(() => setIsVisible(true), 50);
    return () => clearTimeout(timer);
  }, [entry]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    console.log('Input changed:', name, value);
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    try {
      setIsUploading(true);
      console.log('Uploading photos:', files.length, 'files');
      const newPhotos = Array.from(files).filter(file => file.type.startsWith('image/'));
      
      if (newPhotos.length + formData.photos.length > 5) {
        throw new Error('Maximum 5 photos allowed');
      }

      const uploadedPhotos = await Promise.all(
        newPhotos.map(async (file) => {
          const { url } = await uploadImage(
            file,
            'entry-photos',
            formData.offeringType.toLowerCase(),
            userId
          );
          return url;
        })
      );

      console.log('Photos uploaded successfully:', uploadedPhotos);
      setFormData(prev => ({
        ...prev,
        photos: [...prev.photos, ...uploadedPhotos]
      }));
    } catch (error) {
      console.error('Error uploading photos:', error);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = () => {
    console.log('Submitting form data:', formData);
    onSubmit(formData);
  };

  const handleClose = () => {
    console.log('Closing modal');
    setIsVisible(false);
    // Slight delay before actual close to allow animation
    setTimeout(onClose, 200);
  };

  const removePhoto = (index: number) => {
    console.log('Removing photo at index:', index);
    setFormData(prev => ({
      ...prev,
      photos: prev.photos.filter((_, i) => i !== index)
    }));
  };

  return (
    <div 
      className="modal-overlay"
      style={{ 
        opacity: isVisible ? 1 : 0,
        transition: 'opacity 0.2s ease-out'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div 
        className="edit-modal"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>Edit Entry</h2>
          <button onClick={handleClose} className="close-button">×</button>
        </div>
        <div className="modal-content">
          <div className="form-group">
            <label>Title</label>
            <input
              type="text"
              name="title"
              value={formData.title}
              onChange={handleInputChange}
              className="form-input"
            />
          </div>
          <div className="form-group">
            <label>Description</label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              className="form-input"
              rows={4}
            />
          </div>
          <div className="form-group">
            <label>Photos</label>
            <div className="photos-grid">
              {formData.photos.map((photo, index) => (
                <div key={index} className="photo-item">
                  <img src={photo} alt={`Entry photo ${index + 1}`} />
                  <button 
                    onClick={() => removePhoto(index)}
                    className="remove-photo"
                  >
                    ×
                  </button>
                </div>
              ))}
              {formData.photos.length < 5 && (
                <div className="add-photo">
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoUpload}
                    disabled={isUploading}
                  />
                  {isUploading ? 'Uploading...' : 'Add Photo'}
                </div>
              )}
            </div>
          </div>
          <div className="modal-actions">
            <button 
              onClick={handleSubmit}
              className="submit-button"
              disabled={isUpdating}
            >
              {isUpdating ? 'Updating...' : 'Save Changes'}
            </button>
            <button 
              onClick={handleClose}
              className="cancel-button"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}; 