import { NextRequest, NextResponse } from 'next/server';
import { poapService } from '@/lib/services/poapService';
import { 
  supabase, 
  getPOAPClaim, 
  updatePOAPClaim, 
  createPOAPClaim, 
  getPOAPMintLink, 
  updatePOAPMintLink 
} from '@/lib/supabase';

export const runtime = 'edge';

interface ClaimResponse {
  success: boolean;
  message: string;
  data?: {
    poapId?: string;
    mintLink?: string;
    claimUrl?: string; // Direct URL to claim in POAP app
    timestamp?: string;
    gifUrl?: string; // URL to the generated GIF
    gifBuffer?: string; // Base64 encoded GIF for direct use
  };
}

/**
 * Get claim data for a specific claim ID
 */
export async function GET(request: NextRequest): Promise<NextResponse<ClaimResponse>> {
  try {
    // Get claim ID from query parameters
    const { searchParams } = new URL(request.url);
    const claimId = searchParams.get('id');
    const address = searchParams.get('address');
    
    if (!claimId) {
      return NextResponse.json(
        { success: false, message: 'Missing claim ID' },
        { status: 400 }
      );
    }
    
    // Get claim data from Supabase
    try {
      const claim = await getPOAPClaim(claimId);
      
      if (!claim) {
        return NextResponse.json(
          { success: false, message: 'Claim not found' },
          { status: 404 }
        );
      }
      
      // Check if claim has already been used
      if (claim.claimed) {
        return NextResponse.json(
          { success: false, message: 'This claim has already been used' },
          { status: 400 }
        );
      }
      
      // If address is provided, claim the POAP
      if (address) {
        try {
          // Get the mint link
          const mintLink = await getPOAPMintLink(claim.mint_link_id);
          
          if (!mintLink) {
            return NextResponse.json(
              { success: false, message: 'Mint link not found' },
              { status: 404 }
            );
          }
          
          // Claim the POAP
          const claimResult = await poapService.claimPOAP(mintLink.mint_link, address);
          
          if (!claimResult.success) {
            return NextResponse.json(
              { success: false, message: claimResult.message || 'Failed to claim POAP' },
              { status: 400 }
            );
          }
          
          // Update claim and mint link in Supabase
          await updatePOAPClaim(claimId, {
            claimed: true,
            claimed_at: new Date().toISOString(),
            claimed_by: address
          });
          
          await updatePOAPMintLink(mintLink.id, {
            claimed: true,
            claimed_at: new Date().toISOString(),
            claimed_by: address
          });
          
          return NextResponse.json(
            {
              success: true,
              message: 'POAP claimed successfully',
              data: {
                poapId: claimResult.poapId,
                mintLink: claimResult.mintLink,
                timestamp: new Date().toISOString(),
                gifUrl: claim.image_url
              }
            },
            { status: 200 }
          );
        } catch (error) {
          console.error('Error claiming POAP:', error);
          
          return NextResponse.json(
            { success: false, message: 'Failed to claim POAP' },
            { status: 500 }
          );
        }
      }
      
      // Return claim data
      return NextResponse.json(
        {
          success: true,
          message: 'Claim data retrieved successfully',
          data: {
            mintLink: claim.mint_link,
            timestamp: claim.created_at,
            gifUrl: claim.image_url
          }
        },
        { status: 200 }
      );
      
    } catch (error) {
      console.error('Error retrieving claim data:', error);
      
      return NextResponse.json(
        { success: false, message: 'Failed to retrieve claim data' },
        { status: 500 }
      );
    }
    
  } catch (error) {
    console.error('Error processing claim request:', error);
    
    return NextResponse.json(
      { success: false, message: 'Failed to process claim request' },
      { status: 500 }
    );
  }
}

/**
 * Create a new POAP claim
 */
export async function POST(request: NextRequest): Promise<NextResponse<ClaimResponse>> {
  try {
    // Parse request body
    const body = await request.json().catch(err => {
      console.error('Error parsing request body:', err);
      throw new Error('Invalid JSON in request body');
    });
    
    // Validate request
    if (!body.eventId) {
      return NextResponse.json(
        { success: false, message: 'Missing event ID' },
        { status: 400 }
      );
    }
    
    // Check if this is a direct claim (with Ethereum address)
    const directClaim = body.directClaim && body.address;
    
    // Get an available mint link for the event
    let mintLink;
    try {
      // Get an available mint link from Supabase
      const { data, error } = await supabase
        .from('poap_mint_links')
        .select('*')
        .eq('event_id', body.eventId)
        .eq('claimed', false)
        .limit(1);
      
      if (error) throw error;
      
      if (!data || data.length === 0) {
        return NextResponse.json(
          { success: false, message: 'No available mint links for this event' },
          { status: 400 }
        );
      }
      
      mintLink = data[0];
    } catch (error) {
      console.error('Error getting mint link:', error);
      
      return NextResponse.json(
        { success: false, message: 'Failed to get mint link' },
        { status: 500 }
      );
    }
    
    // Process frame data (single image or array of frames)
    let gifUrl = '';
    let gifBuffer = '';
    
    if (body.frameData) {
      try {
        // Prepare data for GIF generation
        const frames = Array.isArray(body.frameData) ? body.frameData : [body.frameData];
        
        // Add a unique identifier to each GIF to ensure uniqueness
        // This could be a timestamp, random number, or user-specific data
        const uniqueId = Date.now().toString() + Math.random().toString(36).substring(2, 10);
        
        // Call the GIF generation endpoint
        const gifResponse = await fetch(new URL('/api/poap/gif', request.url).toString(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            frames,
            delay: body.delay || 200,
            width: body.width || 400,
            height: body.height || 400,
            skipStorage: directClaim, // Skip storage for direct claims to get the buffer
            uniqueId: uniqueId, // Pass the unique identifier
            // Add any user-specific metadata if available
            metadata: {
              address: body.address || '',
              eventId: body.eventId,
              timestamp: new Date().toISOString()
            }
          }),
        });
        
        if (!gifResponse.ok) {
          throw new Error(`GIF generation failed with status: ${gifResponse.status}`);
        }
        
        const gifData = await gifResponse.json();
        
        if (!gifData.success) {
          throw new Error(gifData.message || 'Failed to generate GIF');
        }
        
        // Store GIF URL or buffer
        gifUrl = gifData.data?.gifUrl || '';
        gifBuffer = gifData.data?.gifBuffer || '';
      } catch (error) {
        console.error('Error preparing GIF:', error);
        // Continue without GIF
      }
    }
    
    // Create a unique claim ID
    const claimId = `claim-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
    
    // Create claim in Supabase
    try {
      await createPOAPClaim({
        claim_id: claimId,
        event_id: body.eventId,
        mint_link: mintLink.mint_link,
        mint_link_id: mintLink.id,
        image_url: gifUrl,
        claimed: false
      });
    } catch (error) {
      console.error('Error creating claim:', error);
      
      return NextResponse.json(
        { success: false, message: 'Failed to create claim' },
        { status: 500 }
      );
    }
    
    // For direct claims, claim the POAP immediately
    if (directClaim) {
      try {
        // Claim the POAP
        const claimResult = await poapService.claimPOAP(mintLink.mint_link, body.address);
        
        if (!claimResult.success) {
          return NextResponse.json(
            { success: false, message: claimResult.message || 'Failed to claim POAP' },
            { status: 400 }
          );
        }
        
        // Update claim and mint link in Supabase
        await updatePOAPClaim(claimId, {
          claimed: true,
          claimed_at: new Date().toISOString(),
          claimed_by: body.address
        });
        
        await updatePOAPMintLink(mintLink.id, {
          claimed: true,
          claimed_at: new Date().toISOString(),
          claimed_by: body.address,
          image_url: gifUrl
        });
        
        // Get the POAP app claim URL
        const claimUrl = claimResult.mintLink || `https://app.poap.xyz/claim/${mintLink.qr_hash}`;
        
        return NextResponse.json(
          {
            success: true,
            message: 'POAP claimed successfully',
            data: {
              poapId: claimResult.poapId,
              mintLink: claimResult.mintLink,
              claimUrl,
              timestamp: new Date().toISOString(),
              gifUrl,
              gifBuffer: directClaim ? gifBuffer : undefined
            }
          },
          { status: 200 }
        );
      } catch (error) {
        console.error('Error claiming POAP:', error);
        
        return NextResponse.json(
          { success: false, message: 'Failed to claim POAP' },
          { status: 500 }
        );
      }
    }
    
    // For QR code claims, return the claim ID and mint link
    return NextResponse.json(
      {
        success: true,
        message: 'POAP claim created successfully',
        data: {
          mintLink: `${new URL(request.url).origin}/api/poap/claim?id=${claimId}`,
          timestamp: new Date().toISOString(),
          gifUrl
        }
      },
      { status: 201 }
    );
    
  } catch (error) {
    console.error('Error preparing POAP claim:', error);
    
    return NextResponse.json(
      { success: false, message: `Failed to prepare POAP claim: ${error instanceof Error ? error.message : 'Unknown error'}` },
      { status: 500 }
    );
  }
} 