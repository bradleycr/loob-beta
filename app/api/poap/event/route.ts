import { NextRequest, NextResponse } from 'next/server';
import { poapService, POAPEventCreationParams } from '@/lib/services/poapService';
import { 
  createPOAPEvent, 
  createPOAPMintLink, 
  getPOAPEventByPOAPId 
} from '@/lib/supabase';

export const runtime = 'edge';

interface EventResponse {
  success: boolean;
  message: string;
  data?: {
    eventId?: string;
    eventDetails?: any;
    mintLinks?: any[];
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
    const eventData: POAPEventCreationParams = {
      name: body.name,
      description: body.description,
      start_date: body.startDate || new Date().toISOString().split('T')[0],
      end_date: body.endDate || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      email: body.email || 'your-email@example.com', // In a real app, use the user's email
      requested_codes: body.requestedCodes || 100,
      virtual_event: body.virtualEvent !== undefined ? body.virtualEvent : true,
      private_event: body.privateEvent || false,
      city: body.city || '',
      country: body.country || '',
      event_url: body.eventUrl || '',
    };
    
    // If image data is provided, upload it
    if (body.imageData) {
      try {
        const imageUrl = await poapService.uploadEventImage(body.imageData);
        eventData.image_url = imageUrl;
      } catch (error) {
        console.error('Failed to upload event image:', error);
        // Continue without image
      }
    }
    
    // Create POAP event
    const eventResponse = await poapService.createEvent(eventData);
    
    // Store event in Supabase (if not already stored by the service)
    try {
      const existingEvent = await getPOAPEventByPOAPId(eventResponse.id);
      
      if (!existingEvent) {
        await createPOAPEvent({
          poap_id: eventResponse.id,
          name: eventResponse.name,
          description: eventResponse.description,
          start_date: eventResponse.start_date,
          end_date: eventResponse.end_date,
          image_url: eventResponse.image_url,
          secret: eventResponse.secret
        });
      }
    } catch (dbError) {
      console.error('Failed to store POAP event in database:', dbError);
      // Continue anyway
    }
    
    // Request mint links if specified
    let mintLinks: any[] = [];
    if (body.requestMintLinks && body.mintLinkQuantity) {
      try {
        const linksResponse = await poapService.requestMintLinks(
          eventResponse.id, 
          eventResponse.secret, 
          body.mintLinkQuantity
        );
        mintLinks = linksResponse.links;
        
        // Store mint links in Supabase (if not already stored by the service)
        try {
          for (const link of mintLinks) {
            await createPOAPMintLink({
              event_id: eventResponse.id,
              mint_link: link.claim_url,
              qr_hash: link.qr_hash,
              claimed: link.claimed
            });
          }
        } catch (dbError) {
          console.error('Failed to store POAP mint links in database:', dbError);
          // Continue anyway
        }
      } catch (error) {
        console.error('Failed to request mint links:', error);
        // Continue without mint links
      }
    }
    
    return NextResponse.json(
      {
        success: true,
        message: 'POAP event created successfully',
        data: {
          eventId: eventResponse.id,
          eventDetails: {
            id: eventResponse.id,
            name: eventResponse.name,
            description: eventResponse.description,
            start_date: eventResponse.start_date,
            end_date: eventResponse.end_date,
            secret: eventResponse.secret
          },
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
          eventId: eventDetails.id,
          eventDetails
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