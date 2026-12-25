export interface Listing {
  id: string;
  title: string;
  description: string;
  type: string;
  photos: {
    gallery: string[];
  };
  author: {
    name: string;
    location?: string;
  };
  metadata: {
    createdAt: string;
  };
}

export interface LoobricateData {
  id: string;
  name: string;
  description: string;
  addressLine1: string;
  city: string;
  adminUsername: string;
  tags: string[];
  admins: string[];
  members: string[];
  createdAt: string;
  updatedAt?: string;
  type?: string;
  joinPolicy?: 'open' | 'invite';
  /** Free-text location label (neighbourhood, street, city). */
  location?: string;
  /** Saved pin — present only when the admin set a real spot for the Map. */
  latitude?: number | null;
  longitude?: number | null;
  address?: string;
  status?: string;
  profilePhoto?: string;
  profilePhotoPath?: string;
  coverPhoto?: string;
  coverPhotoPath?: string;
  listings?: Listing[];
} 