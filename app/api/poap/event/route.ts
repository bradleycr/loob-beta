import { NextRequest, NextResponse } from 'next/server';
import { poapService, POAPEvent } from '@/lib/services/poapService';

export const runtime = 'edge';

interface EventResponse {
  success: boolean;
  message: string;
  data?: {
    eventId?: string;
    mintLinks?: string[];
  };
}

export async function POST(request: NextRequest): Promise<NextResponse<EventResponse>> {
  try {
    // Parse request body
    const body = await request.json();
    
    // Validate request
    if (!body.name || !body.description) {
      return NextResponse.json(
        { success: false, message: 'Missing required fields' },
        { status: 400 }
      );
    }
    
    // Prepare event data
    const eventData: Partial<POAPEvent> = {
      name: body.name,
      description: body.description,
      start_date: body.startDate || new Date().toISOString(),
      end_date: body.endDate || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // Default 1 day
      virtual_event: true,
      private_event: body.privateEvent || false,
      supply: body.supply || 100,
      city: body.city || '',
      country: body.country || '',
      event_url: body.eventUrl || '',
    };
    
    // Create POAP event (in a real app, this would call the POAP API)
    const eventId = await poapService.createEvent(eventData);
    
    // Request mint links if specified
    let mintLinks: string[] = [];
    if (body.requestMintLinks && body.mintLinkQuantity) {
      const links = await poapService.requestMintLinks(eventId, body.mintLinkQuantity);
      mintLinks = links.map(link => link.claim_url);
    }
    
    return NextResponse.json(
      {
        success: true,
        message: 'POAP event created successfully',
        data: {
          eventId,
          mintLinks: mintLinks.length > 0 ? mintLinks : undefined
        }
      },
      { status: 201 }
    );
    
  } catch (error) {
    console.error('Error creating POAP event:', error);
    
    return NextResponse.json(
      { success: false, message: 'Failed to create POAP event' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest): Promise<NextResponse<EventResponse>> {
  try {
    // Get event ID from query parameters
    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('id');
    
    if (!eventId) {
      return NextResponse.json(
        { success: false, message: 'Missing event ID' },
        { status: 400 }
      );
    }
    
    // Get event details
    const eventDetails = await poapService.getEventDetails(eventId);
    
    if (!eventDetails) {
      return NextResponse.json(
        { success: false, message: 'Event not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(
      {
        success: true,
        message: 'Event details retrieved successfully',
        data: {
          eventId: eventDetails.id
        }
      },
      { status: 200 }
    );
    
  } catch (error) {
    console.error('Error retrieving POAP event:', error);
    
    return NextResponse.json(
      { success: false, message: 'Failed to retrieve POAP event' },
      { status: 500 }
    );
  }
} 