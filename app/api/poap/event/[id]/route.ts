import { NextRequest, NextResponse } from 'next/server';
import { poapService } from '@/lib/services/poapService';
import { getPOAPMintLinks } from '@/lib/supabase/client';

/**
 * GET /api/poap/event/[id]
 * Returns details for a specific POAP event and its mint links
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const eventId = params.id;
    
    if (!eventId) {
      return NextResponse.json({
        success: false,
        message: 'Event ID is required'
      }, { status: 400 });
    }
    
    // Get the event details
    const event = await poapService.getEvent(eventId);
    
    if (!event) {
      return NextResponse.json({
        success: false,
        message: 'Event not found'
      }, { status: 404 });
    }
    
    // Get mint links for this event
    const mintLinks = await getPOAPMintLinks(eventId);
    
    return NextResponse.json({
      success: true,
      data: {
        event,
        mintLinks
      }
    });
  } catch (error) {
    console.error('Error fetching POAP event:', error);
    return NextResponse.json({
      success: false,
      message: 'Failed to fetch POAP event'
    }, { status: 500 });
  }
} 