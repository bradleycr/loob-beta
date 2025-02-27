import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'edge';

interface ClaimResponse {
  success: boolean;
  message: string;
  data?: {
    poapId?: string;
    mintLink?: string;
    timestamp?: string;
  };
}

export async function GET(request: NextRequest): Promise<NextResponse<ClaimResponse>> {
  try {
    // Get claim ID from query parameters
    const { searchParams } = new URL(request.url);
    const claimId = searchParams.get('id');
    
    if (!claimId) {
      return NextResponse.json(
        { success: false, message: 'Missing claim ID' },
        { status: 400 }
      );
    }
    
    // In a real implementation, this would:
    // 1. Validate the claim ID against your database
    // 2. Check if this claim has already been used
    // 3. Reserve a POAP mint link from your pre-allocated batch
    // 4. Update claim status in your database
    
    // For this demo, we'll simulate a successful claim
    const mockPoapId = `poap-${Date.now()}`;
    const mockMintLink = `https://poap.xyz/claim/${Math.random().toString(36).substring(2, 15)}`;
    
    return NextResponse.json(
      {
        success: true,
        message: 'POAP claim processed successfully',
        data: {
          poapId: mockPoapId,
          mintLink: mockMintLink,
          timestamp: new Date().toISOString()
        }
      },
      { status: 200 }
    );
    
  } catch (error) {
    console.error('Error processing POAP claim:', error);
    
    return NextResponse.json(
      { success: false, message: 'Failed to process POAP claim' },
      { status: 500 }
    );
  }
} 