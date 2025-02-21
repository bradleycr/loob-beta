'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { FaMapMarkerAlt, FaUser, FaTools, FaUsers, FaCamera } from 'react-icons/fa';
import './AddEntry.css';
import { useGlobalState } from '../components/GlobalStateContext';
import { useAddressAutocomplete } from '../src/hooks/useAddressAutocomplete';
import { supabase, uploadImage } from '../lib/supabase/client';
import { getModalClasses, getButtonClasses } from '../utils/styles';
import { componentStyles } from '../styles/theme';

// Add this new type for tag keywords
type TagKeyword = string;

// Define the overall structure of the formData state
interface FormData {
  pseudonym: string;
  email: string;
  phone: string;
  password: string;
  title: string;
  offeringType: string;
  description: string;
  location?: string; // Make optional
  name: string;
  adminUsername: string;
  adminPassword: string;
  tags: TagKeyword[];
  loobricateId: string;
  latitude?: number | null; // Make optional
  longitude?: number | null; // Make optional
  photos: File[];
  photoUrls: string[];
  profilePhoto?: File | null;
  profilePhotoUrl?: string;
}

// Add this after your FormData interface
interface PlaceResult {
  description: string;
  place_id: string;
  structured_formatting: {
    main_text: string;
    secondary_text: string;
  };
}

// Add this interface for address suggestions
interface AddressSuggestion {
  display_name: string;
  lat: string;
  lon: string;
}

const AddEntry: React.FC = () => {
  // Pull initial values from global state
  const { userId, pseudonym, email, phone, isAnonymous } = useGlobalState();

  // Default form type is set to "Location"
  const [selectedType, setSelectedType] = useState<string>('Location');

  // Initialize the form data state with default values
  const [formData, setFormData] = useState<FormData>({
    pseudonym: pseudonym || 'Anonymously Contributed',
    email: email || 'Anonymously Contributed',
    phone: phone || 'N/A',
    password: 'default-password',
    title: '',
    offeringType: '',
    description: '',
    location: '',
    name: '',
    adminUsername: '',
    adminPassword: '',
    tags: [],
    loobricateId: '',
    latitude: null,
    longitude: null,
    photos: [],
    photoUrls: [],
    profilePhoto: null,
    profilePhotoUrl: '',
  });

  // Replace the currentTag state with a simpler keyword input
  const [tagInput, setTagInput] = useState<string>('');
  const [suggestedTags, setSuggestedTags] = useState<string[]>([]);

  // State to handle errors and submission states
  const [error, setError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<boolean>(false);

  // Predefined tag categories
  const predefinedCategories = ['Select a category', 'Capacity', 'Cost', 'Specs', 'Availability', 'Add Your Own'];

  // Add state for available Loobricates
  const [availableLoobricates, setAvailableLoobricates] = useState<Array<{id: string, name: string}>>([]);

  // Add state for address suggestions
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Add state for success message
  const [successMessage, setSuccessMessage] = useState<string>('');

  // Create a ref for the address input
  const addressInputRef = useRef<HTMLInputElement | null>(null);

  // If user is not authenticated, render the form in a disabled state
  const isDisabled = isAnonymous || !userId || userId.startsWith('anon-');

  // Update the AuthOverlay component
  const AuthOverlay = () => (
    <div className="relative w-full h-full flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm" />
      <div className="relative z-10 max-w-md w-full bg-card rounded-xl shadow-2xl border border-border p-6">
        {/* Lock Icon */}
        <div className="w-16 h-16 mb-6 mx-auto rounded-full bg-gradient-to-br from-brand-peach to-brand-rose flex items-center justify-center">
          <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>

        {/* Title */}
        <h3 className="text-2xl font-bold text-text-primary text-center mb-4">
          Sign In to Add Entries
        </h3>

        {/* Content */}
        <div className="space-y-6">
          <p className="text-text-secondary text-center">
            You need to be signed in to add entries to the Loobrary.
            Your contributions help grow our community.
          </p>
          
          <button
            onClick={() => window.location.reload()}
            className="w-full py-3 px-4 bg-gradient-to-r from-brand-peach to-brand-rose text-white rounded-lg font-medium hover:opacity-90 transition-opacity"
          >
            Sign In
          </button>
          
          <p className="text-text-tertiary text-sm text-center">
            Don't have an account? Sign up when you sign in.
          </p>
        </div>
      </div>
    </div>
  );

  // Fetch available Loobricates on component mount
  useEffect(() => {
    const fetchLoobricates = async () => {
      try {
        const response = await fetch('/api/loobricates');
        const data = await response.json();
        setAvailableLoobricates(data);
      } catch (error) {
        console.error('Error fetching Loobricates:', error);
      }
    };
    fetchLoobricates();
  }, []);

  // Update the geocodeAddress function to use Nominatim
  const geocodeAddress = async (address: string): Promise<[number, number] | null> => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1`,
        {
          headers: {
            'Accept-Language': 'de', // Prioritize German results
            'User-Agent': 'Loob App (your@email.com)' // Replace with your contact
          }
        }
      );
      
      if (!response.ok) {
        throw new Error('Failed to geocode address');
      }
      
      const data = await response.json();
      if (data && data[0]) {
        return [parseFloat(data[0].lat), parseFloat(data[0].lon)];
      }
      return null;
    } catch (error) {
      console.error('Geocoding error:', error);
      return null;
    }
  };

  // Update searchAddresses to be non-blocking
  const searchAddresses = async (query: string) => {
    if (query.length < 3) {
      setAddressSuggestions([]);
      return;
    }

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&countrycodes=de&limit=5`,
        {
          headers: {
            'Accept-Language': 'de',
            'User-Agent': 'Loob App (contact@loob.com)'
          }
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        setAddressSuggestions(data);
      }
    } catch (error) {
      console.error('Error fetching address suggestions:', error);
    } finally {
      setIsSearching(false);
    }
  };

  // Create a debounced version of searchAddresses
  const debouncedSearch = useCallback((query: string) => {
    searchAddresses(query);
  }, [searchAddresses]);

  // Update handleAddressChange to use the ref
  const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFormData(prev => ({ ...prev, location: value }));

    if (value.length >= 3) {
      setIsSearching(true);
      debouncedSearch(value);
    } else {
      setAddressSuggestions([]);
    }

    // Refocus the input to prevent losing focus
    if (addressInputRef.current) {
      addressInputRef.current.focus();
    }
  };

  // Update the handleSuggestionClick function
  const handleSuggestionClick = async (suggestion: AddressSuggestion, e: React.MouseEvent) => {
    e.preventDefault(); // Prevent default behavior
    setFormData(prev => ({
        ...prev,
        location: suggestion.display_name,
        latitude: parseFloat(suggestion.lat),
        longitude: parseFloat(suggestion.lon)
    }));
    setAddressSuggestions([]);

    // Refocus the input using the ref
    if (addressInputRef.current) {
      addressInputRef.current.focus();
    }
  };

  // Update form data state when an input changes
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Update the handleTagInputChange function
  const handleTagInputChange = async (value: string) => {
    setTagInput(value);
    
    // Only show suggestions if we have at least 2 characters
    if (value.length >= 2) {
      // Simple tag suggestions based on predefined categories and common tags
      const commonTags = [
        // Location tags
        'indoor', 'outdoor', 'studio', 'venue', 'rehearsal',
        // Gear tags
        'audio', 'lighting', 'video', 'instrument', 'tools', 'equipment',
        // Talent tags
        'musician', 'technician', 'artist', 'producer', 'engineer',
        // Availability tags
        'weekends', 'weekdays', 'evenings', 'full-time', 'part-time',
        // Cost tags
        'free', 'paid', 'negotiable', 'hourly', 'daily'
      ];
      
      // Filter tags that match the input
      const filteredTags = commonTags.filter(tag => 
        tag.toLowerCase().includes(value.toLowerCase())
      );
      
      setSuggestedTags(filteredTags);
    } else {
      setSuggestedTags([]);
    }
  };

  // Update the handleAddTag function
  const handleAddTag = () => {
    if (formData.tags.length >= 5) {
      setError('You can add up to 5 tags only.');
      return;
    }
    if (!tagInput.trim()) {
      setError('Please enter a tag keyword.');
      return;
    }
    setFormData((prev) => ({
      ...prev,
      tags: [...prev.tags, tagInput.trim()],
    }));
    setTagInput(''); // Reset input
    setError('');
  };

  // Remove a tag by its index
  const handleTagRemove = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      tags: prev.tags.filter((_, i) => i !== index), // Filter out the tag at the given index
    }));
  };

  // Update the handleTypeSelection function
  const handleTypeSelection = (type: string) => {
    setSelectedType(type);
    // Update offeringType to use 'venue' instead of 'location'
    setFormData((prev) => ({ 
      ...prev, 
      offeringType: type.toLowerCase() === 'location' ? 'venue' : type.toLowerCase() 
    }));
  };

  // Update the AddressInput component
  const AddressInput = () => {
    const {
      inputValue,
      suggestions,
      loading,
      error: addressError,
      containerRef,
      handleInputChange,
      handleSelectSuggestion,
    } = useAddressAutocomplete({
      onSelect: (address) => {
        setFormData(prev => ({
          ...prev,
          location: address.formatted,
          latitude: address.lat,
          longitude: address.lon
        }));
      }
    });

    return (
      <div className="address-input-container" ref={containerRef}>
        <input
          type="text"
          name="location"
          placeholder="Start typing an address..."
          value={inputValue}
          onChange={handleInputChange}
          className="form-input"
          required
        />
        {loading && (
          <div className="search-indicator">Searching...</div>
        )}
        {suggestions.length > 0 && (
          <ul className="suggestions-list">
            {suggestions.map((suggestion, index) => (
              <li
                key={index}
                className="suggestion-item"
                onClick={() => handleSelectSuggestion(suggestion)}
              >
                {suggestion.display_name}
              </li>
            ))}
          </ul>
        )}
        <p className="field-helper">
          Enter a complete address for accurate mapping
        </p>
        {formData.latitude && formData.longitude && (
          <div className="confirmed-address">
            <div className="confirmation-header">
              <span className="checkmark">✓</span>
              <span>Address Confirmed</span>
            </div>
            <p className="confirmed-address-text">{formData.location}</p>
            <p className="coordinates-text">
              Coordinates: {formData.latitude.toFixed(6)}, {formData.longitude.toFixed(6)}
            </p>
          </div>
        )}
        {addressError && (
          <p className="error-message">{addressError}</p>
        )}
      </div>
    );
  };

  // Update the renderFormFields function
  const renderFormFields = () => {
    switch (selectedType) {
      case 'Location':
        return (
          <>
            <p className="info-text">Add a new venue to the Loobrary.</p>
            <input
              type="text"
              name="title"
              placeholder="Venue Name"
              value={formData.title || ''}
              onChange={handleInputChange}
              className="form-input"
            />
            <textarea
              name="description"
              placeholder="Describe the venue."
              value={formData.description || ''}
              onChange={handleInputChange}
              className="form-input"
            />
          </>
        );
      case 'Talent':
      case 'Gear':
        return (
          <>
            <p className="info-text">{`Add a new ${selectedType.toLowerCase()} to the Loobrary.`}</p>
            <input
              type="text"
              name="title"
              placeholder={`${selectedType} Name`}
              value={formData.title || ''}
              onChange={handleInputChange}
              className="form-input"
            />
            <textarea
              name="description"
              placeholder={`Describe the ${selectedType.toLowerCase()}.`}
              value={formData.description || ''}
              onChange={handleInputChange}
              className="form-input"
            />
          </>
        );
      case 'Loobricate':
        return (
          <>
            <p className="info-text">Provide all required information for Loobricate setup.</p>
            
            <div className="profile-photo-section mb-6">
              <h3 className="text-lg font-bold mb-2">Community Profile Photo</h3>
              <div 
                className="profile-photo-container cursor-pointer"
                onClick={() => document.getElementById('profile-photo-input')?.click()}
              >
                {formData.profilePhotoUrl ? (
                  <img 
                    src={formData.profilePhotoUrl} 
                    alt="Profile preview" 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="profile-photo-placeholder">
                    <FaCamera className="w-12 h-12 opacity-50" />
                  </div>
                )}
                <div className="profile-photo-overlay">
                  <span className="upload-button">
                    <FaCamera className="inline-block mr-2" />
                    Choose Photo
                  </span>
                </div>
              </div>
              <input
                id="profile-photo-input"
                type="file"
                accept="image/*"
                onChange={handleProfilePhotoUpload}
                className="hidden"
              />
              <p className="text-sm text-gray-400 mt-2">
                Upload a square photo (max 5MB)
              </p>
            </div>

            <input
              type="text"
              name="name"
              placeholder="Loobricate Name"
              value={formData.name || ''}
              onChange={handleInputChange}
              className="form-input"
            />
            <textarea
              name="description"
              placeholder="Describe the Loobricate."
              value={formData.description || ''}
              onChange={handleInputChange}
              className="form-input"
            />
            <AddressInput />
            <input
              type="text"
              name="adminUsername"
              placeholder="Admin Username"
              value={formData.adminUsername || ''}
              onChange={handleInputChange}
              className="form-input"
            />
            <input
              type="password"
              name="adminPassword"
              placeholder="Admin Password"
              value={formData.adminPassword || ''}
              onChange={handleInputChange}
              className="form-input"
            />
          </>
        );
      default:
        return null;
    }
  };

  // Add these validation functions
  const validateForm = (): string[] => {
    const errors: string[] = [];

    if (selectedType === 'Loobricate') {
      if (!formData.location || (!formData.latitude && !formData.longitude)) {
        errors.push('Please select a valid address from the suggestions');
      }
      if (!formData.name?.trim()) errors.push('Loobricate name is required');
      if (!formData.adminUsername?.trim()) errors.push('Admin username is required');
      if (!formData.adminPassword?.trim()) errors.push('Admin password is required');
      if (formData.adminPassword?.length < 8) {
        errors.push('Password must be at least 8 characters long');
      }
    } else {
      if (!formData.loobricateId) errors.push('Please select a Loobricate community');
      if (!formData.title?.trim()) errors.push(`${selectedType} name is required`);
    }

    if (!formData.description?.trim()) {
      errors.push('Description is required');
    }

    return errors;
  };

  // Add this after the renderFormFields function
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    // Convert FileList to array and filter for images
    const newPhotos = Array.from(files).filter(file => 
      file.type.startsWith('image/')
    );

    if (newPhotos.length + formData.photos.length > 5) {
      setError('Maximum 5 photos allowed');
      return;
    }

    setFormData(prev => ({
      ...prev,
      photos: [...prev.photos, ...newPhotos]
    }));
  };

  const removePhoto = (index: number) => {
    setFormData(prev => ({
      ...prev,
      photos: prev.photos.filter((_, i) => i !== index)
    }));
  };

  // Add profile photo upload handler
  const handleProfilePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      if (!file.type.startsWith('image/')) {
        setError('Please upload an image file');
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        setError('Image size should be less than 5MB');
        return;
      }

      setFormData(prev => ({
        ...prev,
        profilePhoto: file,
        profilePhotoUrl: URL.createObjectURL(file)
      }));
    } catch (error) {
      console.error('Error handling profile photo:', error);
      setError('Failed to process profile photo');
    }
  };

  // Update the handleSubmit function to handle photo uploads
  const handleSubmit = async () => {
    try {
      setError('');
      setSuccessMessage('');
      
      const validationErrors = validateForm();
      if (validationErrors.length > 0) {
        setError(validationErrors.join('\n'));
        return;
      }

      setIsSubmitting(true);

      // Upload profile photo first if it exists (for Loobricate)
      let profilePhotoData: { url: string; path: string } | null = null;
      if (selectedType === 'Loobricate' && formData.profilePhoto) {
        try {
          profilePhotoData = await uploadImage(
            formData.profilePhoto,
            'entry-photos',
            'profiles',
            userId
          );
        } catch (error) {
          setError(error instanceof Error ? error.message : 'Failed to upload profile photo');
          setIsSubmitting(false);
          return;
        }
      }

      // Upload photos to Supabase storage first
      const photoData: { url: string; path: string }[] = [];
      if (formData.photos.length > 0) {
        try {
          for (const photo of formData.photos) {
            try {
              const { url, path } = await uploadImage(
                photo,
                'entry-photos',
                selectedType.toLowerCase(),
                userId
              );
              photoData.push({ url, path });
            } catch (uploadError) {
              console.error('Error uploading photo:', uploadError);
              throw new Error(
                uploadError instanceof Error
                  ? uploadError.message
                  : 'Failed to upload photo. Please try again.'
              );
            }
          }
        } catch (error) {
          setError(error instanceof Error ? error.message : 'Failed to upload photos. Please try again.');
          setIsSubmitting(false);
          return;
        }
      }

      // For non-Loobricate entries, fetch the Loobricate's location data
      let locationData = {};
      if (selectedType !== 'Loobricate' && formData.loobricateId) {
        try {
          const response = await fetch(`/api/loobricates/${formData.loobricateId}`);
          const loobricate = await response.json();
          locationData = {
            location: loobricate.location,
            latitude: loobricate.latitude,
            longitude: loobricate.longitude
          };
        } catch (error) {
          console.error('Failed to fetch Loobricate location:', error);
        }
      }

      // Prepare the base submission data
      const baseData = {
        ...(selectedType === 'Loobricate' ? {
          location: formData.location,
          latitude: formData.latitude,
          longitude: formData.longitude,
        } : locationData),
        description: formData.description,
        tags: formData.tags,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'active',
        photos: photoData.map(p => p.path),     // Include photos only once
        photoUrls: photoData.map(p => p.url),   // Include photoUrls only once
        createdBy: userId,
        creatorPseudonym: pseudonym
      };

      console.log('Photo data after upload:', photoData);

      // Prepare type-specific data
      const submissionData = selectedType === 'Loobricate' 
        ? {
            ...baseData,
            dataType: 'loobricate',
            name: formData.name,
            adminUsername: formData.adminUsername,
            adminPassword: formData.adminPassword,
            members: [userId],
            admins: [userId],
            profilePhoto: profilePhotoData?.url || null,
          }
        : {
            ...baseData,
            dataType: 'userEntry',
            offeringType: selectedType.toLowerCase(),
            title: formData.title,
            loobricateId: formData.loobricateId || '',
            loobricates: [formData.loobricateId],
            pseudonym,
            email,
            phone
          };

      // Add validation before submission
      if (selectedType !== 'Loobricate' && !formData.loobricateId) {
        setError('Please select a Loobricate community');
        return;
      }

      console.log('Final submission data:', submissionData);

      const response = await fetch('/api/loobrary-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(submissionData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit entry');
      }

      // Set success message based on type
      const successMsg = selectedType === 'Loobricate'
        ? `🎉 Successfully created new Loobricate: "${formData.name}"`
        : `✨ Successfully added ${selectedType.toLowerCase()} "${formData.title}" to ${
            availableLoobricates.find(l => l.id === formData.loobricateId)?.name || 'Loobricate'
          }`;

      setSuccessMessage(successMsg);
      setSubmissionSuccess(true);
      resetForm();

    } catch (error) {
      let errorMsg = '';
      if (error instanceof Error) {
        // Friendly error messages
        switch (true) {
          case error.message.includes('duplicate'):
            errorMsg = selectedType === 'Loobricate'
              ? '⚠️ This Loobricate name is already taken. Please choose another name.'
              : '⚠️ This entry already exists in the selected Loobricate.';
            break;
          case error.message.includes('validation'):
            errorMsg = '⚠️ Please check all required fields and try again.';
            break;
          case error.message.includes('coordinates'):
            errorMsg = '⚠️ Please select a valid address from the suggestions.';
            break;
          default:
            errorMsg = '⚠️ ' + error.message;
        }
      } else {
        errorMsg = '⚠️ An unexpected error occurred. Please try again.';
      }
      setError(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Reset the form
  const resetForm = () => {
    setFormData({
      pseudonym: pseudonym || 'Anonymously Contributed',
      email: email || 'Anonymously Contributed',
      phone: phone || 'N/A',
      password: 'default-password',
      title: '',
      offeringType: '',
      description: '',
      location: '',
      name: '',
      adminUsername: '',
      adminPassword: '',
      tags: [],
      loobricateId: '',
      latitude: null,
      longitude: null,
      photos: [],
      photoUrls: [],
      profilePhoto: null,
      profilePhotoUrl: '',
    });
    setTagInput('');
    setSuggestedTags([]);
    setError('');
    setSubmissionSuccess(false);
  };

  return (
    <div className="add-entry-container relative min-h-[600px]">
      {isDisabled && <AuthOverlay />}
      <div className={`transition-opacity duration-200 ${isDisabled ? 'opacity-25 pointer-events-none blur-[2px]' : 'opacity-100'}`}>
        <div className="entry-type-sections">
          <div className="loobricate-section">
            <h2 className="section-title">Create a Loobricate</h2>
            <div className="entry-type-icons">
              <FaUsers
                className={`icon loobricate-icon ${selectedType === 'Loobricate' ? 'active' : ''}`}
                onClick={() => handleTypeSelection('Loobricate')}
              />
            </div>
            <p className="loobricate-description">
              Create a dedicated space for your community to share and collaborate
            </p>
          </div>

          <div className="loobrary-section">
            <h2 className="section-title">Add to Loobrary</h2>
            <p className="section-description">
              Add resources to an existing Loobricate community
            </p>
            <div className="entry-type-icons">
              <FaMapMarkerAlt
                className={`icon ${selectedType === 'Location' ? 'active' : ''}`}
                onClick={() => handleTypeSelection('Location')}
              />
              <FaUser
                className={`icon ${selectedType === 'Talent' ? 'active' : ''}`}
                onClick={() => handleTypeSelection('Talent')}
              />
              <FaTools
                className={`icon ${selectedType === 'Gear' ? 'active' : ''}`}
                onClick={() => handleTypeSelection('Gear')}
              />
            </div>
          </div>
        </div>

        {selectedType && (
          <>
            <h2 className="subtitle">
              {selectedType === 'Loobricate' 
                ? 'Spawn Loobricate' 
                : selectedType === 'Location' 
                  ? 'Add Venue'
                  : `Add ${selectedType}`}
            </h2>
            <div className="form-container">
              {selectedType !== 'Loobricate' && (
                <div className="loobricate-select-container">
                  <label htmlFor="loobricateId">Select Loobricate Community *</label>
                  <select
                    id="loobricateId"
                    name="loobricateId"
                    value={formData.loobricateId}
                    onChange={handleInputChange}
                    className="form-input"
                    required
                  >
                    <option value="">Select a Loobricate...</option>
                    {availableLoobricates.map(loobricate => (
                      <option key={loobricate.id} value={loobricate.id}>
                        {loobricate.name}
                      </option>
                    ))}
                  </select>
                  <p className="field-description">
                    All entries must be associated with a Loobricate community
                  </p>
                </div>
              )}
              {renderFormFields()}
              <div className="tag-section">
                <h3>Tags</h3>
                <div className="tag-input-container">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => handleTagInputChange(e.target.value)}
                    placeholder="Add keyword tags..."
                    className="form-input tag-input"
                  />
                  <button onClick={handleAddTag} className="small-plus">
                    +
                  </button>
                </div>
                
                {suggestedTags.length > 0 && (
                  <div className="tag-suggestions">
                    {suggestedTags.map((tag, index) => (
                      <div
                        key={index}
                        className="tag-suggestion"
                        onClick={() => {
                          setTagInput(tag);
                          setSuggestedTags([]);
                        }}
                      >
                        {tag}
                      </div>
                    ))}
                  </div>
                )}

                {formData.tags.length > 0 && (
                  <div className="tag-list">
                    {formData.tags.map((tag: string, index: number) => (
                      <div key={index} className="tag-item">
                        <span className="tag-label">{tag}</span>
                        <button className="remove-tag" onClick={() => handleTagRemove(index)}>
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {error && (
                <div className="message error-container">
                  <p className="error-message">{error}</p>
                  <div className="error-help">
                    <p>Please check:</p>
                    <ul>
                      {selectedType === 'Loobricate' ? (
                        <>
                          <li>Loobricate name is unique and filled</li>
                          <li>Admin username and password are set</li>
                          <li>Location is selected from suggestions</li>
                          <li>Description explains the purpose of your Loobricate</li>
                        </>
                      ) : (
                        <>
                          <li>A Loobricate community is selected</li>
                          <li>Title and description are filled</li>
                          <li>Location is selected from suggestions</li>
                          <li>All required fields are complete</li>
                        </>
                      )}
                    </ul>
                  </div>
                </div>
              )}
              <button className="actionButton" onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? 'Submitting...' : 'Submit'}
              </button>
            </div>
          </>
        )}

        {successMessage && (
          <div className="message success-container">
            <p className="success-message">{successMessage}</p>
            <p className="success-help">
              {selectedType === 'Loobricate'
                ? 'Your Loobricate is ready! You can now start adding entries to your community.'
                : 'Your entry has been added successfully! Add more or explore the Loobrary.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

// Simple debounce utility function
function debounce(func: Function, wait: number) {
  let timeout: NodeJS.Timeout;
  return function executedFunction(...args: any[]) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

export default AddEntry;
