/**
 * Unified Offering interface to be used across all components
 */
export interface Offering {
  _id: string;
  id?: string; // Some components use id instead of _id
  title: string;
  description: string;
  offeringType: 'venue' | 'gear' | 'talent' | 'service';
  createdAt: string;
  // Location can be either a string or an object with address and coordinates
  location?: string | {
    address: string;
    coordinates: [number, number];
  };
  pseudonym?: string;
  email?: string;
  phone?: string;
  tags?: string[];
  price?: number;
  status?: 'available' | 'unavailable' | 'maintenance';
  images: string[];
  photos?: string[]; // Some components use photos instead of images
  photoUrls?: string[];
  loobricateId?: string;
  createdBy?: string;
  creatorPseudonym?: string;
  contact?: {
    whatsapp?: string;
    telegram?: string;
  };
  // Allow for additional dynamic fields
  [key: string]: any;
} 