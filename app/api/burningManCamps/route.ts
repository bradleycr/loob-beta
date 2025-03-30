import { NextResponse } from 'next/server';
import { AstraDB, Collection } from '@datastax/astra-db-ts';
// Importing sample data for fallback
import fallbackCampData from '../../../data/burning_man_camps_2024.json';

// Initialize AstraDB with your configuration
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

/**
 * Function to get the 'usersandloobricates' collection for Burning Man data
 */
async function getUsersAndLoobricatesCollection(): Promise<Collection> {
  try {
    const collection = await astraDb.collection('usersandloobricates');
    return collection;
  } catch (error) {
    console.error('Error accessing usersandloobricates collection:', error);
    throw new Error('Database connection failed.');
  }
}

/**
 * GET /api/burningManCamps
 * 
 * Fetch Burning Man camp data from the "usersandloobricates" collection.
 * Falls back to sample data if database query fails.
 */
export async function GET(request: Request) {
  try {
    const collection = await getUsersAndLoobricatesCollection();
    
    // Query for documents with the 'camp' dataType for Burning Man
    const camps = await collection.find({ 
      dataType: 'camp'
    }).toArray();
    
    // If no camps found in DB, use fallback data
    if (!camps || camps.length === 0) {
      console.log('No camps found in database, using fallback data');
      
      // Use the sample data and add coordinates
      const processedFallbackCamps = fallbackCampData.map((camp: any) => {
        // Generate coordinates based on playa_location if not provided
        // These are approximate coordinates for the Black Rock City layout
        let latitude = camp.latitude;
        let longitude = camp.longitude;
        
        // If no coordinates but we have location_string, generate them
        if ((!latitude || !longitude) && camp.location_string) {
          // Calculate based on playa layout - this is simplified
          const { frontage, intersection } = camp.location || {};
          
          if (frontage && intersection) {
            // Create a deterministic but varied coordinate based on location
            const streetOffset = getStreetOffset(frontage);
            const timeOffset = getTimeOffset(intersection);
            
            // Base is Black Rock City center
            latitude = 40.7866 + (streetOffset * 0.001);
            longitude = -119.2063 + (timeOffset * 0.001);
          } else {
            // Random point near playa center if we can't determine
            latitude = 40.7866 + (Math.random() - 0.5) * 0.01;
            longitude = -119.2063 + (Math.random() - 0.5) * 0.01;
          }
        }
        
        return {
          id: camp.uid || `camp-${Math.random().toString(36).substring(2, 9)}`,
          name: camp.name || 'Unnamed Camp',
          description: camp.description || 'No description available',
          latitude: latitude || 40.7866 + (Math.random() - 0.5) * 0.01,
          longitude: longitude || -119.2063 + (Math.random() - 0.5) * 0.01,
          location_string: camp.location_string || 'Unknown Location',
          landmark: camp.landmark,
          playa_location: camp.location, // This contains frontage, intersection, etc.
          uid: camp.uid,
          year: camp.year || 2024,
          url: camp.url,
          contact_email: camp.contact_email,
          hometown: camp.hometown
        };
      });
      
      return NextResponse.json(processedFallbackCamps, { status: 200 });
    }
    
    // Process the camps from the database
    const processedCamps = camps.map(camp => {
      // Convert latitude and longitude if they're stored as strings
      const latitude = typeof camp.latitude === 'string' 
        ? parseFloat(camp.latitude) 
        : camp.latitude;
        
      const longitude = typeof camp.longitude === 'string' 
        ? parseFloat(camp.longitude) 
        : camp.longitude;

      return {
        id: camp._id?.toString() || camp.id || camp.uid,
        name: camp.name || 'Unnamed Camp',
        description: camp.description || 'No description available',
        latitude,
        longitude,
        location_string: camp.location_string || 'Unknown Location',
        landmark: camp.landmark,
        playa_location: camp.location, // This contains frontage, intersection, etc.
        uid: camp.burning_man_uid || camp.uid,
        year: camp.burning_man_year || camp.year || 2024,
        url: camp.url,
        contact_email: camp.contact_email,
        hometown: camp.hometown
      };
    });
    
    return NextResponse.json(processedCamps, { status: 200 });
  } catch (error) {
    console.error('Error fetching Burning Man camp data:', error);
    
    // Fallback to static data if database query fails
    console.log('Using fallback camp data due to database error');
    
    // Use the sample data as fallback
    const processedFallbackCamps = fallbackCampData.map((camp: any) => {
      // Generate coordinates based on playa_location if not provided
      // These are approximate coordinates for the Black Rock City layout
      let latitude = camp.latitude;
      let longitude = camp.longitude;
      
      // If no coordinates but we have location_string, generate them
      if ((!latitude || !longitude) && camp.location_string) {
        // Calculate based on playa layout - this is simplified
        const { frontage, intersection } = camp.location || {};
        
        if (frontage && intersection) {
          // Create a deterministic but varied coordinate based on location
          const streetOffset = getStreetOffset(frontage);
          const timeOffset = getTimeOffset(intersection);
          
          // Base is Black Rock City center
          latitude = 40.7866 + (streetOffset * 0.001);
          longitude = -119.2063 + (timeOffset * 0.001);
        } else {
          // Random point near playa center if we can't determine
          latitude = 40.7866 + (Math.random() - 0.5) * 0.01;
          longitude = -119.2063 + (Math.random() - 0.5) * 0.01;
        }
      }
      
      return {
        id: camp.uid || `camp-${Math.random().toString(36).substring(2, 9)}`,
        name: camp.name || 'Unnamed Camp',
        description: camp.description || 'No description available',
        latitude: latitude || 40.7866 + (Math.random() - 0.5) * 0.01,
        longitude: longitude || -119.2063 + (Math.random() - 0.5) * 0.01,
        location_string: camp.location_string || 'Unknown Location',
        landmark: camp.landmark,
        playa_location: camp.location, // This contains frontage, intersection, etc.
        uid: camp.uid,
        year: camp.year || 2024,
        url: camp.url,
        contact_email: camp.contact_email,
        hometown: camp.hometown
      };
    });
    
    return NextResponse.json(processedFallbackCamps, { status: 200 });
  }
}

/**
 * Helper function to get a coordinate offset based on street/frontage
 */
function getStreetOffset(frontage: string): number {
  if (!frontage) return 0;
  
  // Esplanade is closest to center
  if (frontage.includes('Esplanade')) return 1;
  
  // A through L streets
  const streetLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];
  for (let i = 0; i < streetLetters.length; i++) {
    if (frontage.includes(streetLetters[i])) {
      return i + 2; // +2 to account for Esplanade
    }
  }
  
  return 0;
}

/**
 * Helper function to get a coordinate offset based on time/intersection
 */
function getTimeOffset(intersection: string): number {
  if (!intersection) return 0;
  
  // Look for hour:minute pattern (e.g., "2:30", "10:00")
  const timeMatch = intersection.match(/(\d+):(\d+)/);
  if (!timeMatch) return 0;
  
  const hour = parseInt(timeMatch[1], 10);
  const minute = parseInt(timeMatch[2], 10);
  
  // Convert time to a position on the clock (0-11)
  // 12 o'clock is 0, 3 o'clock is 3, etc.
  return ((hour % 12) * 60 + minute) / 60;
} 