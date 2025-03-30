import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';

const SMITHERY_SERVER_API = 'https://server.smithery.ai';
const SMITHERY_API_KEY = process.env.SMITHERY_API_KEY || process.env.NEXT_PUBLIC_SMITHERY_API_KEY;

/**
 * Server-side proxy endpoint for Smithery API memory connections
 */
export async function GET(request: NextRequest) {
  try {
    // Check if API key is configured
    if (!SMITHERY_API_KEY) {
      console.error('Smithery API key not configured on server');
      return NextResponse.json(
        { error: 'Smithery API key not configured' }, 
        { status: 500 }
      );
    }

    // Get URL params
    const { searchParams } = new URL(request.url);
    const memoryId = searchParams.get('memoryId');
    const userId = searchParams.get('userId');
    
    // Validate required fields
    if (!memoryId || !userId) {
      return NextResponse.json(
        { error: 'Missing required query parameters: memoryId or userId' }, 
        { status: 400 }
      );
    }

    // Make request to Smithery API
    try {
      const response = await axios.get(
        `${SMITHERY_SERVER_API}/@jlia0/servers/api/connections/${memoryId}`,
        {
          headers: {
            'Authorization': `Bearer ${SMITHERY_API_KEY}`,
            'Content-Type': 'application/json'
          },
          params: { userId }
        }
      );
      
      // Return successful response
      return NextResponse.json(response.data);
    } catch (apiError: any) {
      console.error('Error from Smithery API (connections):', apiError.message);
      
      // Return error response with status code
      return NextResponse.json(
        { 
          error: 'Error from Smithery API', 
          details: apiError.response?.data || apiError.message 
        }, 
        { status: apiError.response?.status || 500 }
      );
    }
  } catch (error: any) {
    console.error('Server error in Smithery API proxy (connections):', error);
    
    // Return generic error response
    return NextResponse.json(
      { error: 'Server error in Smithery API proxy', message: error.message }, 
      { status: 500 }
    );
  }
} 