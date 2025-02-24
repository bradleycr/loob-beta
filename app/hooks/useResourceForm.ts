import { useState, useEffect, useCallback } from 'react';

export interface ResourceFormData {
  type: 'venue' | 'gear' | 'talent' | 'other';
  name: string;
  description: string;
  location?: {
    address?: string;
    coordinates?: {
      lat: number;
      lng: number;
    };
  };
  tags: string[];
  availability?: string;
  conditions?: string;
  pricing?: {
    amount?: number;
    currency?: string;
    unit?: string;
  };
  contact?: {
    email?: string;
    phone?: string;
    website?: string;
  };
  specifications?: {
    [key: string]: string | number | boolean;
  };
  images?: string[];
  capacity?: number;
  amenities?: string[];
}

interface UseResourceFormProps {
  initialData?: Partial<ResourceFormData>;
  onSubmit?: (data: ResourceFormData) => Promise<void>;
  onStateChange?: (state: { isProcessing: boolean }) => void;
}

export const useResourceForm = ({ 
  initialData, 
  onSubmit,
  onStateChange 
}: UseResourceFormProps = {}) => {
  const [formData, setFormData] = useState<Partial<ResourceFormData>>(initialData || {});
  const [isValid, setIsValid] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Notify parent component of state changes
  useEffect(() => {
    onStateChange?.({ isProcessing });
  }, [isProcessing, onStateChange]);

  // Pre-fill form from LLM output
  const preFillFromLLM = useCallback(async (llmResponse: string) => {
    try {
      setIsProcessing(true);
      const parsed = JSON.parse(llmResponse);
      
      if (parsed.type === 'resource_upload' && parsed.data) {
        // Clear any existing errors
        setErrors({});
        
        // Update form data
        setFormData(prev => ({
          ...prev,
          ...parsed.data
        }));
        
        // Validate the new data
        validateForm(parsed.data);
        
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error parsing LLM response:', error);
      setErrors(prev => ({
        ...prev,
        parse: 'Failed to parse the response. Please try again or fill the form manually.'
      }));
      return false;
    } finally {
      setIsProcessing(false);
    }
  }, []);

  // Validate form data
  const validateForm = useCallback((data: Partial<ResourceFormData>) => {
    const newErrors: Record<string, string> = {};

    // Required fields
    if (!data.type) newErrors.type = 'Resource type is required';
    if (!data.name) newErrors.name = 'Name is required';
    if (!data.description) newErrors.description = 'Description is required';
    if (!data.tags?.length) newErrors.tags = 'At least one tag is required';

    // Validate pricing if provided
    if (data.pricing?.amount) {
      if (data.pricing.amount < 0) {
        newErrors.pricing = 'Price amount must be positive';
      }
      if (!data.pricing.currency) {
        newErrors.pricing = 'Currency is required when specifying price';
      }
      if (!data.pricing.unit) {
        newErrors.pricing = 'Price unit is required (e.g., per hour, per day)';
      }
    }

    // Validate capacity if provided
    if (data.capacity !== undefined) {
      if (data.capacity < 0) {
        newErrors.capacity = 'Capacity must be positive';
      }
      if (data.type === 'venue' && !data.capacity) {
        newErrors.capacity = 'Capacity is required for venues';
      }
    }

    // Validate contact information
    if (data.contact) {
      if (data.contact.email && !isValidEmail(data.contact.email)) {
        newErrors.email = 'Invalid email address';
      }
      if (data.contact.phone && !isValidPhone(data.contact.phone)) {
        newErrors.phone = 'Invalid phone number';
      }
      if (data.contact.website && !isValidURL(data.contact.website)) {
        newErrors.website = 'Invalid website URL';
      }
    }

    setErrors(newErrors);
    setIsValid(Object.keys(newErrors).length === 0);
  }, []);

  // Helper validation functions
  const isValidEmail = (email: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const isValidPhone = (phone: string) => {
    return /^\+?[\d\s-]{8,}$/.test(phone);
  };

  const isValidURL = (url: string) => {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  };

  // Update form field
  const updateField = useCallback((field: keyof ResourceFormData, value: any) => {
    setFormData(prev => {
      const updated = { ...prev, [field]: value };
      validateForm(updated);
      return updated;
    });
  }, [validateForm]);

  // Handle form submission
  const handleSubmit = async () => {
    if (!isValid || isSubmitting || isProcessing) return;
    
    setIsSubmitting(true);
    try {
      if (onSubmit) {
        await onSubmit(formData as ResourceFormData);
      }
    } catch (error) {
      console.error('Error submitting resource:', error);
      setErrors(prev => ({
        ...prev,
        submit: 'Failed to submit resource. Please try again.'
      }));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Reset form
  const resetForm = useCallback(() => {
    setFormData(initialData || {});
    setErrors({});
    setIsValid(false);
    setIsProcessing(false);
    setIsSubmitting(false);
  }, [initialData]);

  // Validate on initial data change
  useEffect(() => {
    if (initialData) {
      validateForm(initialData);
    }
  }, [initialData, validateForm]);

  return {
    formData,
    errors,
    isValid,
    isSubmitting,
    isProcessing,
    updateField,
    handleSubmit,
    resetForm,
    preFillFromLLM
  };
}; 