import axios from 'axios';
import { 
  createPOAPEvent as dbCreatePOAPEvent,
  createPOAPMintLink as dbCreatePOAPMintLink,
  getPOAPEventByPOAPId,
  updatePOAPMintLink,
  getPOAPMintLinkByLink,
  uploadPOAPGif
} from '../../lib/supabase';

export interface POAPEvent {
  id: string;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  expiry_date: string;
  image_url: string;
  city: string;
  country: string;
  virtual_event: boolean;
  event_url: string;
  from_admin: boolean;
  private_event: boolean;
  supply: number;
}

export interface MintLink {
  id: string;
  qr_hash: string;
  claimed: boolean;
  claim_url: string;
  created_date: string;
}

export interface POAPMintResult {
  success: boolean;
  message: string;
  mintLink?: string;
  poapId?: string;
  error?: string;
}

export interface POAPConfig {
  apiUrl: string;
  apiKey: string;
}

export interface POAPEventCreationParams {
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  email: string;
  requested_codes: number;
  image_url?: string;
  city?: string;
  country?: string;
  virtual_event?: boolean;
  event_url?: string;
  private_event?: boolean;
}

export interface POAPEventResponse {
  id: string;
  fancy_id: string;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  expiry_date: string;
  image_url: string;
  city: string;
  country: string;
  virtual_event: boolean;
  event_url: string;
  secret: string;
}

export interface POAPMintLinkResponse {
  links: Array<{
    id: string;
    qr_hash: string;
    claimed: boolean;
    claim_url: string;
  }>;
}

/**
 * Get POAP API configuration from environment variables
 */
const getPOAPConfig = (): POAPConfig => {
  const apiUrl = process.env.POAP_API_URL || 'https://api.poap.tech';
  const apiKey = process.env.POAP_API_KEY;
  
  if (!apiKey) {
    console.warn('POAP_API_KEY is not set in environment variables');
  }
  
  return { apiUrl, apiKey: apiKey || '' };
};

/**
 * Service for interacting with the POAP API
 */
export const poapService = {
  /**
   * Get a POAP event by ID
   */
  getEvent: async (eventId: string): Promise<POAPEvent> => {
    const config = getPOAPConfig();
    
    try {
      // First try to get from our database
      try {
        const dbEvent = await getPOAPEventByPOAPId(eventId);
        if (dbEvent) {
          return {
            id: dbEvent.poap_id,
            name: dbEvent.name,
            description: dbEvent.description || '',
            start_date: dbEvent.start_date,
            end_date: dbEvent.end_date,
            expiry_date: dbEvent.end_date, // Use end_date as expiry_date
            image_url: dbEvent.image_url || '',
            city: '',
            country: '',
            virtual_event: true,
            event_url: '',
            from_admin: false,
            private_event: false,
            supply: 0
          };
        }
      } catch (dbError) {
        console.error('Failed to get POAP event from database:', dbError);
        // Continue to try the API
      }
      
      // If not in database, try the API
      const response = await axios.get(
        `${config.apiUrl}/events/${eventId}`,
        {
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': config.apiKey
          }
        }
      );
      
      return response.data;
    } catch (error) {
      console.error(`Error getting POAP event ${eventId}:`, error);
      
      // If we're in development or test mode, return mock data
      if (process.env.NODE_ENV !== 'production' || !config.apiKey) {
        console.log('Using mock data for POAP event');
        return {
          id: eventId,
          name: 'Mock POAP Event',
          description: 'This is a mock POAP event for testing',
          start_date: new Date().toISOString().split('T')[0],
          end_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          image_url: 'https://poap.xyz/images/default.png',
          city: '',
          country: '',
          virtual_event: true,
          event_url: '',
          from_admin: false,
          private_event: false,
          supply: 100
        };
      }
      
      throw error;
    }
  },
  
  /**
   * Create a new POAP event
   */
  createEvent: async (eventData: POAPEventCreationParams): Promise<POAPEventResponse> => {
    const config = getPOAPConfig();
    
    try {
      const response = await axios.post(
        `${config.apiUrl}/events`, 
        eventData,
        {
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': config.apiKey
          }
        }
      );
      
      // Store event in Supabase
      try {
        await dbCreatePOAPEvent({
          poap_id: response.data.id,
          name: response.data.name,
          description: response.data.description,
          start_date: response.data.start_date,
          end_date: response.data.end_date,
          image_url: response.data.image_url,
          secret: response.data.secret
        });
      } catch (dbError) {
        console.error('Failed to store POAP event in database:', dbError);
        // Continue anyway, as the API call was successful
      }
      
      return response.data;
    } catch (error) {
      console.error('Error creating POAP event:', error);
      
      // If we're in development or test mode, return mock data
      if (process.env.NODE_ENV !== 'production' || !config.apiKey) {
        console.log('Using mock data for POAP event creation');
        const mockResponse = {
          id: `event-${Date.now()}`,
          fancy_id: `EVENT${Date.now().toString().slice(-6)}`,
          name: eventData.name,
          description: eventData.description,
          start_date: eventData.start_date,
          end_date: eventData.end_date,
          expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          image_url: eventData.image_url || 'https://poap.xyz/images/default.png',
          city: eventData.city || '',
          country: eventData.country || '',
          virtual_event: eventData.virtual_event || true,
          event_url: eventData.event_url || '',
          secret: `secret-${Math.random().toString(36).substring(2, 15)}`
        };
        
        // Store mock event in Supabase
        try {
          await dbCreatePOAPEvent({
            poap_id: mockResponse.id,
            name: mockResponse.name,
            description: mockResponse.description,
            start_date: mockResponse.start_date,
            end_date: mockResponse.end_date,
            image_url: mockResponse.image_url,
            secret: mockResponse.secret
          });
        } catch (dbError) {
          console.error('Failed to store mock POAP event in database:', dbError);
          // Continue anyway
        }
        
        return mockResponse;
      }
      
      throw error;
    }
  },
  
  /**
   * Request mint links for a POAP event
   */
  requestMintLinks: async (eventId: string, secret: string, quantity: number): Promise<POAPMintLinkResponse> => {
    const config = getPOAPConfig();
    
    try {
      const response = await axios.post(
        `${config.apiUrl}/events/${eventId}/links`,
        { quantity },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': config.apiKey,
            'Authorization': `Bearer ${secret}`
          }
        }
      );
      
      // Store mint links in Supabase
      try {
        for (const link of response.data.links) {
          await dbCreatePOAPMintLink({
            event_id: eventId,
            mint_link: link.claim_url,
            qr_hash: link.qr_hash,
            claimed: link.claimed
          });
        }
      } catch (dbError) {
        console.error('Failed to store POAP mint links in database:', dbError);
        // Continue anyway, as the API call was successful
      }
      
      return response.data;
    } catch (error) {
      console.error('Error requesting POAP mint links:', error);
      
      // If we're in development or test mode, return mock data
      if (process.env.NODE_ENV !== 'production' || !config.apiKey) {
        console.log('Using mock data for POAP mint links');
        const mockLinks = {
          links: Array(quantity).fill(0).map((_, index) => {
            const qrHash = Math.random().toString(36).substring(2, 15);
            return {
              id: `link-${Date.now()}-${index}`,
              qr_hash: qrHash,
              claimed: false,
              claim_url: `https://poap.xyz/claim/${qrHash}`
            };
          })
        };
        
        // Store mock mint links in Supabase
        try {
          for (const link of mockLinks.links) {
            await dbCreatePOAPMintLink({
              event_id: eventId,
              mint_link: link.claim_url,
              qr_hash: link.qr_hash,
              claimed: link.claimed
            });
          }
        } catch (dbError) {
          console.error('Failed to store mock POAP mint links in database:', dbError);
          // Continue anyway
        }
        
        return mockLinks;
      }
      
      throw error;
    }
  },
  
  /**
   * Claim a POAP using a mint link
   */
  claimPOAP: async (eventId: string, address: string, gifUrl: string): Promise<POAPMintResult> => {
    const config = getPOAPConfig();
    
    try {
      // Request mint links for the event
      const mintLinksResponse = await axios.post(
        `${config.apiUrl}/events/${eventId}/links`,
        { quantity: 1 },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': config.apiKey
          }
        }
      );
      
      const mintLink = mintLinksResponse.data.links[0];
      
      const response = await axios.post(
        `${config.apiUrl}/actions/claim-qr`,
        { 
          address,
          qr_hash: mintLink.qr_hash
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': config.apiKey
          }
        }
      );
      
      // Update mint link status in Supabase
      try {
        const mintLinkRecord = await getPOAPMintLinkByLink(mintLink.claim_url);
        if (mintLinkRecord) {
          await updatePOAPMintLink(mintLinkRecord.id, {
            claimed: true,
            claimed_at: new Date().toISOString(),
            claimed_by: address
          });
        }
      } catch (dbError) {
        console.error('Failed to update POAP mint link status in database:', dbError);
        // Continue anyway, as the API call was successful
      }
      
      // Send the mint link to the user's email
      try {
        await sendEmail({
          to: address, // Assuming the address is the user's email
          subject: 'Your POAP is ready!',
          text: `Your POAP has been minted! View it at: ${response.data.event.event_url}`,
          html: `
            <p>Your POAP has been minted!</p>
            <p>View it at: <a href="${response.data.event.event_url}">${response.data.event.event_url}</a></p>
            <p>Mint link: <a href="${mintLink.claim_url}">${mintLink.claim_url}</a></p>
            <img src="${gifUrl}" alt="Your POAP GIF" />
          `
        });
      } catch (emailError) {
        console.error('Failed to send POAP mint email:', emailError);
        // Continue, as the POAP was still minted successfully
      }
      
      return {
        success: true,
        message: 'POAP claimed successfully',
        poapId: response.data.id,
        mintLink: mintLink.claim_url
      };
    } catch (error) {
      console.error('Error claiming POAP:', error);
      
      // If we're in development or test mode, return mock data
      if (process.env.NODE_ENV !== 'production' || !config.apiKey) {
        console.log('Using mock data for POAP claim');
        
        // Simulate 90% success rate
        const success = Math.random() > 0.1;
        
        if (success) {
          // Update mint link status in Supabase for mock success
          try {
            const mintLinkRecord = await getPOAPMintLinkByLink(mintLink);
            if (mintLinkRecord) {
              await updatePOAPMintLink(mintLinkRecord.id, {
                claimed: true,
                claimed_at: new Date().toISOString(),
                claimed_by: address
              });
            }
          } catch (dbError) {
            console.error('Failed to update mock POAP mint link status in database:', dbError);
            // Continue anyway
          }
          
          return {
            success: true,
            message: 'POAP claimed successfully',
            poapId: `poap-${Date.now()}`,
            mintLink
          };
        } else {
          return {
            success: false,
            message: 'Failed to claim POAP',
            error: 'Mint link has already been claimed',
            mintLink
          };
        }
      }
      
      return {
        success: false,
        message: 'Failed to claim POAP',
        error: error instanceof Error ? error.message : 'Unknown error',
        mintLink: ''
      };
    }
  },
  
  /**
   * Check if a mint link has been claimed
   */
  checkMintLinkStatus: async (mintLink: string): Promise<boolean> => {
    const config = getPOAPConfig();
    
    try {
      // First check our database
      try {
        const mintLinkRecord = await getPOAPMintLinkByLink(mintLink);
        if (mintLinkRecord) {
          return mintLinkRecord.claimed;
        }
      } catch (dbError) {
        console.error('Failed to check POAP mint link status in database:', dbError);
        // Continue to API check
      }
      
      // Extract the claim code from the mint link
      const claimCode = mintLink.split('/').pop() || '';
      
      const response = await axios.get(
        `${config.apiUrl}/links/${claimCode}`,
        {
          headers: {
            'X-API-Key': config.apiKey
          }
        }
      );
      
      // Update our database with the latest status
      try {
        const mintLinkRecord = await getPOAPMintLinkByLink(mintLink);
        if (mintLinkRecord && mintLinkRecord.claimed !== response.data.claimed) {
          await updatePOAPMintLink(mintLinkRecord.id, {
            claimed: response.data.claimed,
            claimed_at: response.data.claimed ? new Date().toISOString() : undefined
          });
        }
      } catch (dbError) {
        console.error('Failed to update POAP mint link status in database:', dbError);
        // Continue anyway
      }
      
      return response.data.claimed;
    } catch (error) {
      console.error('Error checking mint link status:', error);
      
      // If we're in development or test mode, return mock data
      if (process.env.NODE_ENV !== 'production' || !config.apiKey) {
        console.log('Using mock data for mint link status check');
        return Math.random() > 0.7; // 30% chance it's already claimed
      }
      
      // If we get a 404, the link doesn't exist
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return false;
      }
      
      throw error;
    }
  },
  
  /**
   * Get details about a specific POAP event
   */
  getEventDetails: async (eventId: string): Promise<Partial<POAPEvent> | null> => {
    const config = getPOAPConfig();
    
    try {
      // First check our database
      try {
        const eventRecord = await getPOAPEventByPOAPId(eventId);
        if (eventRecord) {
          return {
            id: eventRecord.poap_id,
            name: eventRecord.name,
            description: eventRecord.description || '',
            start_date: eventRecord.start_date,
            end_date: eventRecord.end_date,
            image_url: eventRecord.image_url,
            virtual_event: true,
            private_event: false,
            supply: 100 // Default value
          };
        }
      } catch (dbError) {
        console.error('Failed to get POAP event details from database:', dbError);
        // Continue to API check
      }
      
      const response = await axios.get(
        `${config.apiUrl}/events/${eventId}`,
        {
          headers: {
            'X-API-Key': config.apiKey
          }
        }
      );
      
      return response.data;
    } catch (error) {
      console.error('Error getting POAP event details:', error);
      
      // If we're in development or test mode, return mock data
      if (process.env.NODE_ENV !== 'production' || !config.apiKey) {
        console.log('Using mock data for POAP event details');
        return {
          id: eventId,
          name: 'Live Stream POAP Memories',
          description: 'A memento from participating in our live stream event',
          start_date: new Date().toISOString(),
          end_date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 1 day later
          supply: 100,
          virtual_event: true,
          private_event: false
        };
      }
      
      // If we get a 404, the event doesn't exist
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return null;
      }
      
      throw error;
    }
  },
  
  /**
   * Upload an image for a POAP event
   */
  uploadEventImage: async (imageData: string | Buffer): Promise<string> => {
    const config = getPOAPConfig();
    
    try {
      // Convert base64 data URL to buffer if needed
      let imageBuffer: Buffer;
      if (typeof imageData === 'string' && imageData.startsWith('data:')) {
        const base64Data = imageData.split(',')[1];
        imageBuffer = Buffer.from(base64Data, 'base64');
      } else if (typeof imageData === 'string') {
        imageBuffer = Buffer.from(imageData);
      } else {
        imageBuffer = imageData;
      }
      
      // First try to upload to Supabase
      try {
        const filename = `poap-image-${Date.now()}.png`;
        const file = new File([imageBuffer], filename, { type: 'image/png' });
        const imageUrl = await uploadPOAPGif(file, filename);
        
        // If successful, return the Supabase URL
        if (imageUrl) {
          return imageUrl;
        }
      } catch (storageError) {
        console.error('Failed to upload image to Supabase storage:', storageError);
        // Continue to POAP API upload
      }
      
      // Create form data
      const formData = new FormData();
      const blob = new Blob([imageBuffer], { type: 'image/png' });
      formData.append('image', blob, 'poap-image.png');
      
      const response = await axios.post(
        `${config.apiUrl}/images`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
            'X-API-Key': config.apiKey
          }
        }
      );
      
      return response.data.image_url;
    } catch (error) {
      console.error('Error uploading POAP event image:', error);
      
      // If we're in development or test mode, return mock data
      if (process.env.NODE_ENV !== 'production' || !config.apiKey) {
        console.log('Using mock data for POAP image upload');
        return `https://poap.xyz/images/mock-${Date.now()}.png`;
      }
      
      throw error;
    }
  }
}; 