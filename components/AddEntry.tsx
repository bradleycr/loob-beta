'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FaMapMarkerAlt, FaUser, FaTools, FaUsers, FaCamera, FaImage, FaTimes, FaExclamationCircle } from 'react-icons/fa';
import './AddEntry.css';
import { useGlobalState } from '../components/GlobalStateContext';
import { useAddressAutocomplete } from '../hooks/useAddressAutocomplete';
import { supabase, uploadImage } from '../lib/supabase/client';
import AuthPanel from './AuthPanel';
import { dispatchLoobOpen } from '../lib/deepLinks';
// Styles are managed via AddEntry.css and Tailwind classes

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
  tags: TagKeyword[];
  loobricateId: string;
  latitude?: number | null; // Make optional
  longitude?: number | null; // Make optional
  availability: 'available' | 'on_request';
  freeToBorrow: boolean;
  lendingNotes: string;
  photos: File[];
  photoUrls: string[];
  profilePhoto?: File | null;
  profilePhotoUrl?: string;
  profilePhotoPath?: string;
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

interface AddressInputProps {
  errorMessage?: string;
  location?: string;
  latitude?: number | null;
  longitude?: number | null;
  onSelect: (address: { formatted: string; lat: number; lon: number }) => void;
}

// Defined at module scope: a component declared inside AddEntry's render body is
// recreated on every render, so React remounts it (and re-runs its hooks) on
// every state change — which broke typing in the address field.
const AddressInput = ({ errorMessage, location, latitude, longitude, onSelect }: AddressInputProps) => {
  const {
    inputValue,
    suggestions,
    loading,
    error: addressError,
    containerRef,
    handleInputChange,
    handleSelectSuggestion,
  } = useAddressAutocomplete({ onSelect });

  return (
    <div className="address-input-container" ref={containerRef}>
      <div className="field-label">
        <label htmlFor="location" className="block text-sm font-medium text-gray-200">
          Location
        </label>
        <span className="field-required">Required</span>
      </div>
      <input
        type="text"
        id="location"
        name="location"
        value={inputValue}
        onChange={handleInputChange}
        placeholder="Enter an address"
        className={`form-input ${errorMessage ? 'error' : ''}`}
        autoComplete="off"
      />
      {errorMessage && (
        <div className="input-error-message">
          <FaExclamationCircle />
          <span>{errorMessage}</span>
        </div>
      )}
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
      {latitude && longitude && (
        <div className="confirmed-address">
          <div className="confirmation-header">
            <span className="checkmark">✓</span>
            <span>Address Confirmed</span>
          </div>
          <p className="confirmed-address-text">{location}</p>
          <p className="coordinates-text">
            Coordinates: {latitude.toFixed(6)}, {longitude.toFixed(6)}
          </p>
        </div>
      )}
      {addressError && (
        <p className="error-message">{addressError}</p>
      )}
    </div>
  );
};

export const AddEntry: React.FC<{
  initialLoobricateId?: string;
  /** Name of the place carried in from its page's "Put something on the shelf". */
  initialLoobricateName?: string;
}> = ({ initialLoobricateId, initialLoobricateName }) => {
  // Pull initial values from global state
  const { userId, pseudonym, email, phone, isAnonymous, connectedLoobricates, setConnectedLoobricates } = useGlobalState();

  // Add debug logging for auth state
  useEffect(() => {
    console.log('[AddEntry] Auth state:', {
      userId,
      isAnonymous,
      hasUserId: !!userId,
      isAnonId: typeof userId === 'string' && userId.startsWith('anon-')
    });
  }, [userId, isAnonymous]);

  // Communities the user can add to. Fresh accounts have no connected communities yet,
  // so we also offer every Loobricate from /api/loobricates and join the chosen one on submit.
  // A place page's "Put something on the shelf" carries its place in: the form
  // starts on that place, the screen names it, and "Change place" drops it.
  const [carriedPlaceId, setCarriedPlaceId] = useState<string>(initialLoobricateId || '');
  const [publicLoobricates, setPublicLoobricates] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!userId || (typeof userId === 'string' && userId.startsWith('anon-'))) return;
    let cancelled = false;
    fetch('/api/loobricates')
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (cancelled || !Array.isArray(list)) return;
        setPublicLoobricates(
          list
            .filter((l: any) => l && l.id && l.name)
            .map((l: any) => ({ id: l.id as string, name: l.name as string }))
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const loobricateChoices: { id: string; name: string }[] = (() => {
    const out: { id: string; name: string }[] = [];
    const seen = new Set<string>();
    const add = (l: any) => {
      if (!l || typeof l !== 'object' || !l.id || !l.name || typeof l.name !== 'string') return;
      if (seen.has(l.id)) return;
      seen.add(l.id);
      out.push({ id: l.id, name: l.name });
    };
    if (Array.isArray(connectedLoobricates)) connectedLoobricates.forEach(add);
    publicLoobricates.forEach(add);
    if (carriedPlaceId && !seen.has(carriedPlaceId)) {
      out.unshift({ id: carriedPlaceId, name: initialLoobricateName || 'This place' });
    }
    return out;
  })();
  const carriedPlaceName = carriedPlaceId
    ? loobricateChoices.find((c) => c.id === carriedPlaceId)?.name || initialLoobricateName || ''
    : '';

  // Make sure the signed-in user is a member of the community they picked. The route is
  // idempotent, so calling it on every submit is safe (best effort - never blocks the entry).
  const ensureMembership = async (loobricateId: string) => {
    if (!userId || !loobricateId) return;
    try {
      await fetch(`/api/loobricates/${loobricateId}/members`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action: 'add' }),
      });
    } catch {
      /* best effort: the entry is still created */
    }
  };

  // Start with no type picked: the entry cards below choose it. Defaulting to
  // "Location" while offeringType was empty left the add page with a heading and
  // a submit button over a blank form.
  const [selectedType, setSelectedType] = useState<string>('');
  const [lastSuccessType, setLastSuccessType] = useState<string>('');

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
    tags: [],
    loobricateId: initialLoobricateId || '',
    latitude: null,
    longitude: null,
    availability: 'available',
    freeToBorrow: true,
    lendingNotes: '',
    photos: [],
    photoUrls: [],
    profilePhoto: null,
    profilePhotoUrl: '',
    profilePhotoPath: '',
  });

  // Replace the currentTag state with a simpler keyword input
  const [tagInput, setTagInput] = useState<string>('');
  const [suggestedTags, setSuggestedTags] = useState<string[]>([]);

  // State to handle errors and submission states
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState(false);

  // Predefined tag categories
  const predefinedCategories = ['Select a category', 'Capacity', 'Cost', 'Specs', 'Availability', 'Add Your Own'];

  // Add state for address suggestions
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Add state for success message
  const [successMessage, setSuccessMessage] = useState<string>('');

  // Create a ref for the address input
  const addressInputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLDivElement | null>(null);

  // Update the isDisabled check to be more reliable
  const isDisabled = !userId || (typeof userId === 'string' && userId.startsWith('anon-'));

  // Add a state for tracking field-specific errors
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Leave the Add view without signing in (X button, Escape, or "Back to Loob").
  const dismissAddGate = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('loob:navigate', { detail: 'Chat' }));
    }
  }, []);

  useEffect(() => {
    if (!isDisabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissAddGate();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDisabled, dismissAddGate]);

  // Plain render function (not a nested component): AddEntry re-renders on its own timers, and a
  // component type recreated on every render would remount AuthPanel and wipe whatever is typed.
  // Rendered through a portal to <body> with a viewport-fixed, scrollable backdrop. The old
  // in-place `absolute` overlay lived inside the page layout, so on short/narrow windows the
  // fixed mobile bottom bar (z-index 9999) covered the lower half of the form and the submit
  // button could not be clicked. At z-index 10000 the whole card is always reachable.
  const renderAuthOverlay = () => {
    if (typeof document === 'undefined') return null;
    return createPortal(
      <div
        className="add-entry-auth-overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-entry-auth-title"
      >
        <div className="add-entry-auth-backdrop" aria-hidden="true" />
        {/* min-height wrapper keeps the card centered when it fits and lets it scroll when
            taller than the viewport; bottom padding clears the mobile bottom nav bar. */}
        <div className="add-entry-auth-scroll">
          <div className="add-entry-auth-card">
            <button
              type="button"
              onClick={dismissAddGate}
              aria-label="Close sign in"
              className="add-entry-auth-close"
            >
              <FaTimes aria-hidden="true" />
            </button>

            {/* Title */}
            <h3 id="add-entry-auth-title" className="add-entry-auth-title">
              Sign in to add an entry
            </h3>
            <p className="add-entry-auth-sub">
              Enter your email and we&apos;ll send a one-tap sign-in link. New here? The same link creates your account.
            </p>

            {/* Real auth right where the form is — no redirect to the login screen */}
            <AuthPanel />

            <p className="add-entry-auth-footer">
              Just browsing?{' '}
              <button type="button" className="add-entry-auth-backlink" onClick={dismissAddGate}>
                Back to Loob
              </button>
            </p>
          </div>
        </div>
      </div>,
      document.body
    );
  };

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

  // Add handleTagKeyDown function
  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      if (!formData.tags.includes(tagInput.trim())) {
        setFormData(prev => ({
          ...prev,
          tags: [...prev.tags, tagInput.trim()]
        }));
      }
      setTagInput('');
    }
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
    setError('');
    setFieldErrors({});
    setSuccessMessage('');
    // Update offeringType to use 'venue' instead of 'location'
    setFormData((prev) => ({ 
      ...prev, 
      offeringType: type.toLowerCase() === 'location' ? 'venue' : type.toLowerCase() 
    }));
    // On mobile the type picker collapses, so show the form immediately.
    window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      const isCompact = typeof window.matchMedia === 'function'
        && window.matchMedia('(max-width: 767px)').matches;
      if (isCompact) {
        if (typeof container.scrollTo === 'function') container.scrollTo({ top: 0 });
        else container.scrollTop = 0;
      } else {
        formRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  const clearSelectedType = () => {
    setSelectedType('');
    setError('');
    setFieldErrors({});
    window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      if (typeof container.scrollTo === 'function') container.scrollTo({ top: 0 });
      else container.scrollTop = 0;
    });
  };

  // Address selection handler (AddressInput is defined at module level below so
  // it keeps a stable component identity across renders; defining it inline
  // remounted it on every state change and reset the address input).
  const handleAddressSelect = useCallback(
    (address: { formatted: string; lat: number; lon: number }) => {
      setFormData(prev => ({
        ...prev,
        location: address.formatted,
        latitude: address.lat,
        longitude: address.lon
      }));
    },
    []
  );

  // Update the renderFormFields function
  const renderFormFields = () => {
    if (selectedType !== 'Loobricate' && loobricateChoices.length === 0) {
      return (
        <div className="loobricate-empty-hint" role="status">
          <div>
            <strong>No Loobricate to add this to yet</strong>
            <p>
              Every space, gear and skill lives inside a Loobricate community. Create
              yours and you&apos;ll manage it automatically as its admin.
            </p>
          </div>
          <button type="button" className="loobricate-empty-action" onClick={() => handleTypeSelection('Loobricate')}>
            Create a Loobricate
          </button>
        </div>
      );
    }
    switch (formData.offeringType.toLowerCase()) {
      case 'venue':
      case 'gear':
      case 'talent':
        return (
          <div className="space-y-6">
            {/* Error summary at the top if there are errors */}
            {Object.keys(fieldErrors).length > 0 && (
              <div className="error-summary">
                <div className="error-summary-title">
                  <FaExclamationCircle />
                  <span>Please fix the following issues:</span>
                </div>
                <ul className="error-summary-list">
                  {Object.values(fieldErrors).map((error, index) => (
                    <li key={index}>{error}</li>
                  ))}
                </ul>
              </div>
            )}
            
            <div>
              <div className="field-label">
                <label htmlFor="title" className="block text-sm font-medium text-gray-200">
                  Title
                </label>
                <span className="field-required">Required</span>
              </div>
              <input
                type="text"
                name="title"
                id="title"
                value={formData.title}
                onChange={handleInputChange}
                className={`mt-1 block w-full rounded-md border-gray-600 bg-gray-700 text-white shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm form-input ${fieldErrors.title ? 'error' : ''}`}
                placeholder={`Enter a title for your ${selectedType.toLowerCase()} offering`}
              />
              {renderFieldError('title')}
            </div>

            <div>
              <div className="field-label">
                <label htmlFor="description" className="block text-sm font-medium text-gray-200">
                  Description
                </label>
                <span className="field-required">Required</span>
              </div>
              <textarea
                name="description"
                id="description"
                value={formData.description}
                onChange={handleInputChange}
                rows={4}
                className={`mt-1 block w-full rounded-md border-gray-600 bg-gray-700 text-white shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm form-input ${fieldErrors.description ? 'error' : ''}`}
                placeholder={`Describe your ${selectedType.toLowerCase()} offering`}
              />
              {renderFieldError('description')}
            </div>

            {/* Loobricate Selection */}
            <div>
              <div className="field-label">
                <label htmlFor="loobricateId" className="block text-sm font-medium text-gray-200">
                  Loobricate Community
                </label>
                <span className="field-required">Required</span>
              </div>
              <select
                name="loobricateId"
                id="loobricateId"
                value={formData.loobricateId || ''}
                onChange={handleInputChange}
                className={`mt-1 block w-full rounded-md border-gray-600 bg-gray-700 text-white shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm form-input ${fieldErrors.loobricateId ? 'error' : ''}`}
              >
                <option value="">Select a Loobricate</option>
                {loobricateChoices.map((loob) => (
<option key={loob.id} value={loob.id}>
{loob.name}
</option>
))}
              </select>
              {renderFieldError('loobricateId')}
            </div>

            {/* Photo Upload Section */}
            <div>
              <div className="field-label">
                <label className="block text-sm font-medium text-gray-200">
                  Photos
                </label>
                <span className="field-optional">Up to 5 · optional</span>
              </div>
              <div className={`photo-upload-container ${fieldErrors.photos ? 'error' : ''}`}>
                {renderPhotoUpload()}
              </div>
              {renderFieldError('photos')}
            </div>

            {/* Location Input */}
            <div>
              <div className="field-label">
                <label className="block text-sm font-medium text-gray-200">
                  Location
                </label>
              </div>
              <AddressInput errorMessage={fieldErrors.location} location={formData.location} latitude={formData.latitude} longitude={formData.longitude} onSelect={handleAddressSelect} />
            </div>

            {/* Availability and lending terms: the same fields the Loobrary's
                Share a resource form asks for, so both add doors give the same result. */}
            <div>
              <div className="field-label">
                <label htmlFor="availability" className="block text-sm font-medium text-gray-200">
                  Availability
                </label>
              </div>
              <select
                id="availability"
                name="availability"
                value={formData.availability}
                onChange={handleInputChange}
                className="mt-1 block w-full rounded-md border-gray-600 bg-gray-700 text-white shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm form-input"
              >
                <option value="available">Available</option>
                <option value="on_request">On request</option>
              </select>
            </div>

            <div>
              <div className="field-label">
                <label htmlFor="lendingNotes" className="block text-sm font-medium text-gray-200">
                  Lending notes
                </label>
                <span className="field-optional">Optional</span>
              </div>
              <input
                type="text"
                id="lendingNotes"
                name="lendingNotes"
                value={formData.lendingNotes}
                onChange={handleInputChange}
                className="mt-1 block w-full rounded-md border-gray-600 bg-gray-700 text-white shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm form-input"
                placeholder="e.g. pick up and return same week"
              />
            </div>

            <label className="add-entry-checkbox">
              <input
                type="checkbox"
                checked={formData.freeToBorrow}
                onChange={(e) => setFormData((prev) => ({ ...prev, freeToBorrow: e.target.checked }))}
              />
              <span>Free to borrow</span>
            </label>

            {/* Tags Input */}
            <div>
              <label className="block text-sm font-medium text-gray-200">
                Tags
              </label>
              <div className="mt-1 flex flex-wrap gap-2">
                {formData.tags.map((tag, index) => (
                  <span
                    key={index}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-700 text-gray-200"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => handleTagRemove(index)}
                      className="ml-1 inline-flex items-center p-0.5 rounded-full text-gray-400 hover:text-gray-200 focus:outline-none"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <input
                type="text"
                placeholder="Add tags (press Enter after each tag)"
                value={tagInput}
                onChange={(e) => handleTagInputChange(e.target.value)}
                onKeyDown={handleTagKeyDown}
                className="mt-1 block w-full rounded-md border-gray-600 bg-gray-700 text-white shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm form-input"
              />
            </div>
          </div>
        );
      case 'loobricate':
        return (
          <>
            {/* Error summary at the top if there are errors */}
            {Object.keys(fieldErrors).length > 0 && (
              <div className="error-summary">
                <div className="error-summary-title">
                  <FaExclamationCircle />
                  <span>Please fix the following issues:</span>
                </div>
                <ul className="error-summary-list">
                  {Object.values(fieldErrors).map((error, index) => (
                    <li key={index}>{error}</li>
                  ))}
                </ul>
              </div>
            )}
            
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
                data-testid="profile-photo-upload"
              />
              <p className="text-sm text-gray-400 mt-2">
                Upload a square photo (max 5MB)
              </p>
            </div>

            <div className="field-label">
              <label htmlFor="name" className="block text-sm font-medium text-gray-200">
                Loobricate Name
              </label>
              <span className="field-required">Required</span>
            </div>
            <input
              type="text"
              name="name"
              id="name"
              placeholder="Loobricate Name"
              value={formData.name || ''}
              onChange={handleInputChange}
              className={`form-input ${fieldErrors.name ? 'error' : ''}`}
            />
            {renderFieldError('name')}
            
            <div className="field-label">
              <label htmlFor="description" className="block text-sm font-medium text-gray-200">
                Description
              </label>
              <span className="field-required">Required</span>
            </div>
            <textarea
              name="description"
              id="description"
              placeholder="Describe the Loobricate."
              value={formData.description || ''}
              onChange={handleInputChange}
              className={`form-input ${fieldErrors.description ? 'error' : ''}`}
            />
            {renderFieldError('description')}
            
            <AddressInput errorMessage={fieldErrors.location} location={formData.location} latitude={formData.latitude} longitude={formData.longitude} onSelect={handleAddressSelect} />
            
            <p className="loobricate-admin-note">
              You&apos;ll be the admin of this Loobricate. There&apos;s no extra password to remember:
              manage it whenever you&apos;re signed in to Loob.
            </p>
          </>
        );
      default:
        return null;
    }
  };

  // Add these validation functions
  const validateForm = (): string[] => {
    const errors: string[] = [];
    const newFieldErrors: Record<string, string> = {};

    if (selectedType === 'Loobricate') {
      if (!formData.location || (!formData.latitude && !formData.longitude)) {
        errors.push('Please select a valid address from the suggestions');
        newFieldErrors.location = 'Please select a valid address from the suggestions';
      }
      if (!formData.name?.trim()) {
        errors.push('Loobricate name is required');
        newFieldErrors.name = 'Loobricate name is required';
      }
      if (!formData.location || (!formData.latitude && !formData.longitude)) {
        errors.push('Please select a valid address from the suggestions');
        newFieldErrors.location = 'Please select a valid address from the suggestions';
      }
    } else {
      if (!formData.loobricateId) {
        errors.push('Please select a Loobricate community');
        newFieldErrors.loobricateId = 'Please select a Loobricate community';
      }
      if (!formData.title?.trim()) {
        errors.push(`${selectedType} name is required`);
        newFieldErrors.title = `${selectedType} name is required`;
      }
    }

    if (!formData.description?.trim()) {
      errors.push('Description is required');
      newFieldErrors.description = 'Description is required';
    }

    // Photos are optional: the server generates a Loob cover when none are uploaded.
    // Uploaded images are capped at 5 in both the UI and the API.

    setFieldErrors(newFieldErrors);
    return errors;
  };

  // Add this after the renderFormFields function
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const remainingSlots = 5 - formData.photos.length;
    
    if (remainingSlots <= 0) {
      alert('Maximum 5 photos allowed');
      return;
    }

    const newFiles = files.slice(0, remainingSlots);
    const validFiles = newFiles.filter(file => {
      if (!file.type.startsWith('image/')) {
        alert('Please upload only image files');
        return false;
      }
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        alert('Image size should be less than 5MB');
        return false;
      }
      return true;
    });

    if (validFiles.length === 0) return;

    setIsUploading(true);
    try {
      const uploadPromises = validFiles.map(async (file) => {
        const { url, path } = await uploadImage(
          file,
          'entry-photos',
          formData.offeringType.toLowerCase(),
          userId
        );
        return { url, path };
      });

      const results = await Promise.all(uploadPromises);
      
      setFormData(prev => ({
        ...prev,
        photos: [...prev.photos, ...validFiles],
        photoUrls: [...prev.photoUrls, ...results.map(r => r.url)]
      }));
    } catch (error) {
      console.error('Error uploading photos:', error);
      alert('Failed to upload photos. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemovePhoto = (index: number) => {
    setFormData(prev => ({
      ...prev,
      photos: prev.photos.filter((_, i) => i !== index),
      photoUrls: prev.photoUrls.filter((_, i) => i !== index)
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

      setIsUploading(true);
      const uploaded = await uploadImage(file, 'entry-photos', 'loobricate-profiles', userId);
      setFormData(prev => ({
        ...prev,
        profilePhoto: file,
        profilePhotoUrl: uploaded.url,
        profilePhotoPath: uploaded.path,
      }));
    } catch (error) {
      console.error('Error handling profile photo:', error);
      setError(error instanceof Error ? error.message : 'Failed to upload profile photo');
    } finally {
      setIsUploading(false);
    }
  };

  // Update the handleSubmit function to handle photo uploads
  const handleSubmit = async () => {
    const errors = validateForm();
    if (errors.length > 0) {
      setError(errors.join('\n'));
      // Scroll to the first error field
      const firstErrorField = document.querySelector('.form-input.error');
      if (firstErrorField) {
        firstErrorField.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      // Handle Loobricate creation
      if (selectedType === 'Loobricate') {
        const loobricateData = {
          name: formData.name,
          description: formData.description,
          location: formData.location,
          latitude: formData.latitude,
          longitude: formData.longitude,
          profilePhoto: formData.profilePhotoUrl,
          profilePhotoPath: formData.profilePhotoPath,
          createdBy: userId,
          creatorPseudonym: pseudonym,
          status: 'active'
        };

        const loobricateResponse = await fetch('/api/loobricates', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(loobricateData),
        });

        if (!loobricateResponse.ok) {
          throw new Error('Failed to create Loobricate');
        }

        const loobricate = await loobricateResponse.json();
        // The creator joins their own community so it shows up in the Add tab right away.
        if (loobricate && loobricate._id) {
          await ensureMembership(loobricate._id);
          setPublicLoobricates((prev) =>
            prev.some((l) => l.id === loobricate._id) ? prev : [...prev, { id: loobricate._id, name: loobricate.name }]
          );
          // Mirror the creator's new community into global state immediately so the
          // Add form's Loobricate picker and the Loobrary tab can see it without a reload.
          setConnectedLoobricates([
            ...(connectedLoobricates || [])
              .filter((l: any) => (typeof l === 'string' ? l : l?.id) !== loobricate._id)
              .map((l: any) =>
                typeof l === 'string'
                  ? ({
                      id: l,
                      name: l,
                      description: '',
                      address: '',
                      adminUsername: '',
                      tags: [],
                      type: 'community',
                      members: [],
                      admins: [],
                      dataType: 'loobricate',
                    } as any)
                  : l
              ),
            {
              id: String(loobricate._id),
              name: loobricate.name || 'Unnamed Loobricate',
              description: loobricate.description || '',
              address: loobricate.address || '',
              adminUsername: loobricate.adminUsername || '',
              tags: loobricate.tags || [],
              type: (loobricate.type as any) || 'community',
              members: loobricate.members || (userId ? [userId] : []),
              admins: loobricate.admins || (userId ? [userId] : []),
              role: 'admin' as const,
              isLoobricate: true,
              dataType: 'loobricate',
            },
          ] as any);
        }
        setSuccessMessage('Loobricate created successfully!');
        setLastSuccessType('Loobricate');
      } 
      // Handle resource entry creation
      else {
        await ensureMembership(formData.loobricateId);
        const entryData = {
          title: formData.title,
          description: formData.description,
          offeringType: formData.offeringType.toLowerCase(),
          location: formData.location,
          tags: formData.tags,
          photos: formData.photoUrls,
          createdBy: userId,
          creatorPseudonym: pseudonym,
          loobricateId: formData.loobricateId,
          latitude: formData.latitude,
          longitude: formData.longitude,
          availability: formData.availability,
          freeToBorrow: formData.freeToBorrow,
          lendingNotes: formData.lendingNotes.trim() || undefined,
          lendingTerms: {
            free: formData.freeToBorrow,
            ...(formData.lendingNotes.trim() ? { notes: formData.lendingNotes.trim() } : {}),
          },
          status: formData.availability
        };

        const response = await fetch('/api/entries', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(entryData),
        });

        if (!response.ok) {
          const failure = await response.json().catch(() => null);
          throw new Error(failure?.error || 'Failed to create entry');
        }

        setSuccessMessage('Entry added successfully!');
        setLastSuccessType(selectedType);
        if (carriedPlaceId && formData.loobricateId === carriedPlaceId) {
          // Back to the place page this add came from.
          dispatchLoobOpen({ kind: 'loobricate', id: carriedPlaceId });
        }
      }

      // Reset form after successful submission and return to the type picker.
      resetForm();
      setSelectedType('');
    } catch (error) {
      console.error('Error submitting form:', error);
      setError(error instanceof Error ? error.message : 'Failed to submit form');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Update resetForm to handle both types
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
      tags: [],
      loobricateId: '',
      latitude: null,
      longitude: null,
      availability: 'available',
      freeToBorrow: true,
      lendingNotes: '',
      photos: [],
      photoUrls: [],
      profilePhoto: null,
      profilePhotoUrl: '',
      profilePhotoPath: '',
    });
    setTagInput('');
    setSuggestedTags([]);
    setError('');
    setFieldErrors({});
    setSubmissionSuccess(false);
  };

  // Update the renderPhotoUpload function to include error state
  const renderPhotoUpload = () => {
    return (
      <div className="photo-upload-section">
        <div className="photo-grid">
          {formData.photoUrls.map((url, index) => (
            <div key={index} className="photo-item">
              <img src={url} alt={`Upload ${index + 1}`} />
              <button
                type="button"
                onClick={() => handleRemovePhoto(index)}
                className="remove-photo"
              >
                <FaTimes />
              </button>
            </div>
          ))}
          
          {formData.photoUrls.length < 5 && (
            <div 
              className="photo-upload-placeholder"
              onClick={() => document.getElementById('photo-upload')?.click()}
            >
              <FaImage className="upload-icon" />
              <span>Add Photo</span>
            </div>
          )}
        </div>
        
        <input
          id="photo-upload"
          type="file"
          accept="image/*"
          onChange={handlePhotoUpload}
          multiple={formData.photoUrls.length < 5}
          className="hidden"
          data-testid="photo-upload"
        />
        
        <p className="text-xs text-gray-400 mt-2">
          Upload up to 5 photos (max 5MB each). No photo? We&apos;ll generate a Loob cover automatically.
        </p>
      </div>
    );
  };

  // Add a helper function to render field error messages
  const renderFieldError = (fieldName: string) => {
    if (!fieldErrors[fieldName]) return null;
    
    return (
      <div className="input-error-message">
        <FaExclamationCircle />
        <span>{fieldErrors[fieldName]}</span>
      </div>
    );
  };

  return (
    <div ref={containerRef} className={`add-entry-container relative min-h-[600px] ${selectedType ? 'has-selection' : ''}`}>
      {isDisabled && renderAuthOverlay()}
      <div className={`add-entry-content transition-opacity duration-200 ${isDisabled ? 'opacity-25 pointer-events-none blur-[2px]' : 'opacity-100'}`}>
        {carriedPlaceId && (
          <div className="add-entry-place-bar" role="status">
            <span>
              Adding to <strong>{carriedPlaceName || 'this place'}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setCarriedPlaceId('');
                setFormData((prev) => ({ ...prev, loobricateId: '' }));
              }}
            >
              Change place
            </button>
          </div>
        )}
        {selectedType && (
          <div className="add-entry-selected-bar">
            <span>New {selectedType === 'Location' ? 'Space' : selectedType === 'Talent' ? 'Skill' : selectedType}</span>
            <button type="button" onClick={clearSelectedType}>Change type</button>
          </div>
        )}
        <div className="entry-type-sections">
          <div
            className={`loobricate-section entry-type-card ${selectedType === 'Loobricate' ? 'selected' : ''} ${carriedPlaceId ? 'is-carried' : ''}`}
            role="button"
            tabIndex={0}
            aria-pressed={selectedType === 'Loobricate'}
            onClick={() => handleTypeSelection('Loobricate')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleTypeSelection('Loobricate');
              }
            }}
          >
            <h2 className="section-title">Create a Loobricate</h2>
            <div className="entry-type-icons">
              <FaUsers className="icon loobricate-icon" aria-hidden />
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
            <div className="entry-type-icons" role="group" aria-label="Resource type">
              <button
                type="button"
                className={`entry-type-option ${selectedType === 'Location' ? 'active' : ''}`}
                aria-pressed={selectedType === 'Location'}
                onClick={() => handleTypeSelection('Location')}
              >
                <FaMapMarkerAlt className="icon" aria-hidden />
                <span>Space</span>
              </button>
              <button
                type="button"
                className={`entry-type-option ${selectedType === 'Gear' ? 'active' : ''}`}
                aria-pressed={selectedType === 'Gear'}
                onClick={() => handleTypeSelection('Gear')}
              >
                <FaTools className="icon" aria-hidden />
                <span>Gear</span>
              </button>
              <button
                type="button"
                className={`entry-type-option ${selectedType === 'Talent' ? 'active' : ''}`}
                aria-pressed={selectedType === 'Talent'}
                onClick={() => handleTypeSelection('Talent')}
              >
                <FaUser className="icon" aria-hidden />
                <span>Skill</span>
              </button>
            </div>
          </div>
        </div>

        {selectedType && (
          <>
            <h2 className="subtitle">
              {selectedType === 'Loobricate' 
                ? 'Create Loobricate'
                : selectedType === 'Location'
                  ? 'Add Space'
                  : selectedType === 'Talent'
                    ? 'Add Skill'
                    : `Add ${selectedType}`}
            </h2>
            <div ref={formRef} className="form-container">
              {renderFormFields()}
              {!(selectedType !== 'Loobricate' && loobricateChoices.length === 0) && (
                <button className="btn-fleshy w-full" onClick={handleSubmit} disabled={isSubmitting}>
                  {isSubmitting ? 'Submitting...' : 'Submit'}
                </button>
              )}
            </div>
          </>
        )}

        {successMessage && (
          <div className="message success-container">
            <p className="success-message">{successMessage}</p>
            <p className="success-help">
              {lastSuccessType === 'Loobricate'
                ? 'Your Loobricate is ready! You use the Add tab to add entries to it, and Manage on its profile to edit it.'
                : 'Your entry has been added successfully! Add more or explore the Loobrary.'}
            </p>
            {lastSuccessType !== 'Loobricate' && (
              <button
                type="button"
                className="btn-fleshy explore-loobrary-btn"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('loob:navigate', { detail: 'Loobrary' }));
                }}
              >
                Explore the Loobrary
              </button>
            )}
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

