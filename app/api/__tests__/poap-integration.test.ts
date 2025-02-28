import { NextRequest } from 'next/server';
import { POST as createEvent, GET as getEvent } from '../poap/event/route';
import { POST as prepareClaimPOAP, GET as claimPOAP } from '../poap/claim/route';
import * as poapService from '../../../lib/services/poapService';
import * as supabase from '../../../lib/supabase';

// Mock the poapService
jest.mock('../../../lib/services/poapService', () => ({
  poapService: {
    createEvent: jest.fn(),
    requestMintLinks: jest.fn(),
    getEventDetails: jest.fn(),
    claimPOAP: jest.fn(),
    checkMintLinkStatus: jest.fn(),
    uploadEventImage: jest.fn()
  }
}));

// Mock the Supabase functions
jest.mock('../../../lib/supabase', () => {
  const mockSupabaseFrom = jest.fn().mockReturnValue({
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis()
  });
  
  // Mock data for mint links
  mockSupabaseFrom.mockImplementation((table) => {
    if (table === 'poap_mint_links') {
      return {
        select: jest.fn().mockReturnThis(),
        insert: jest.fn().mockReturnThis(),
        update: jest.fn().mockReturnThis(),
        delete: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnValue({
          data: [
            {
              id: 'link-id',
              event_id: 'event123',
              mint_link: 'https://poap.xyz/claim/hash0',
              qr_hash: 'hash0',
              claimed: false
            }
          ],
          error: null
        })
      };
    }
    
    return {
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnValue({
        data: [],
        error: null
      })
    };
  });
  
  return {
    createPOAPEvent: jest.fn().mockResolvedValue({ id: 'db-event-id' }),
    createPOAPMintLink: jest.fn().mockResolvedValue({ id: 'db-link-id' }),
    getPOAPEventByPOAPId: jest.fn().mockResolvedValue(null),
    updatePOAPMintLink: jest.fn().mockResolvedValue({ id: 'db-link-id', claimed: true }),
    getPOAPMintLinkByLink: jest.fn().mockResolvedValue(null),
    uploadPOAPGif: jest.fn().mockResolvedValue('https://example.com/poap-gif.gif'),
    createPOAPClaim: jest.fn().mockResolvedValue({ id: 'db-claim-id' }),
    getPOAPClaim: jest.fn().mockImplementation((claimId) => {
      if (claimId === 'claimed') {
        return Promise.resolve({ 
          id: 'db-claim-id', 
          claim_id: claimId, 
          claimed: true,
          mint_link: 'https://poap.xyz/claim/hash0'
        });
      }
      return Promise.resolve({ 
        id: 'db-claim-id', 
        claim_id: claimId, 
        claimed: false,
        mint_link: 'https://poap.xyz/claim/hash0',
        event_id: 'event123',
        mint_link_id: 'link-id'
      });
    }),
    updatePOAPClaim: jest.fn().mockResolvedValue({ id: 'db-claim-id', claimed: true }),
    supabase: {
      from: mockSupabaseFrom,
      storage: {
        from: jest.fn().mockReturnValue({
          upload: jest.fn().mockResolvedValue({ data: { path: 'gifs/test.gif' }, error: null }),
          getPublicUrl: jest.fn().mockReturnValue({ data: { publicUrl: 'https://example.com/test.gif' } }),
          remove: jest.fn().mockResolvedValue({ error: null })
        })
      }
    }
  };
});

// Mock the GIF generation endpoint
jest.mock('../poap/gif/route', () => ({
  POST: jest.fn().mockImplementation(async () => {
    return new Response(
      JSON.stringify({
        success: true,
        message: 'GIF generated successfully',
        data: {
          gifUrl: 'https://storage.example.com/poap-gifs/mock-gif.gif'
        }
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  })
}));

// Mock the NextRequest
const createMockRequest = (method: string, url: string, body?: any): NextRequest => {
  const request = {
    method,
    url,
    headers: new Headers({
      'Content-Type': 'application/json'
    }),
    json: jest.fn().mockResolvedValue(body || {}),
    nextUrl: new URL(url)
  } as unknown as NextRequest;
  
  return request;
};

describe('POAP Integration Flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Reset Supabase mock implementations for each test
    (supabase.getPOAPClaim as jest.Mock).mockImplementation((claimId) => {
      if (claimId === 'claimed') {
        return Promise.resolve({ 
          id: 'db-claim-id', 
          claim_id: claimId, 
          claimed: true,
          mint_link: 'https://poap.xyz/claim/hash0'
        });
      }
      return Promise.resolve({ 
        id: 'db-claim-id', 
        claim_id: claimId, 
        claimed: false,
        mint_link: 'https://poap.xyz/claim/hash0',
        event_id: 'event123',
        mint_link_id: 'link-id'
      });
    });
  });
  
  // Increase timeout to 30 seconds
  it('should complete the full POAP flow from event creation to claiming', async () => {
    // Step 1: Mock the event creation response
    const mockEventResponse = {
      id: 'event123',
      fancy_id: 'TESTEVENT',
      name: 'Test Event',
      description: 'Test Description',
      start_date: '2023-06-01',
      end_date: '2023-06-02',
      expiry_date: '2023-07-02',
      image_url: 'https://poap.xyz/images/default.png',
      city: '',
      country: '',
      virtual_event: true,
      event_url: '',
      secret: 'secret123'
    };
    
    (poapService.poapService.createEvent as jest.Mock).mockResolvedValue(mockEventResponse);
    
    // Step 2: Mock the mint links response
    const mockMintLinksResponse = {
      links: Array(5).fill(0).map((_, i) => ({
        id: `link${i}`,
        qr_hash: `hash${i}`,
        claimed: false,
        claim_url: `https://poap.xyz/claim/hash${i}`
      }))
    };
    
    (poapService.poapService.requestMintLinks as jest.Mock).mockResolvedValue(mockMintLinksResponse);
    
    // Step 3: Mock the event details response
    (poapService.poapService.getEventDetails as jest.Mock).mockResolvedValue({
      id: 'event123',
      name: 'Test Event',
      description: 'Test Description',
      start_date: '2023-06-01',
      end_date: '2023-06-02',
      expiry_date: '2023-07-02',
      image_url: 'https://poap.xyz/images/default.png',
      city: '',
      country: '',
      virtual_event: true,
      event_url: '',
      supply: 100
    });
    
    // Step 4: Mock the mint link status check
    (poapService.poapService.checkMintLinkStatus as jest.Mock).mockResolvedValue(false);
    
    // Step 5: Mock the POAP claim response
    (poapService.poapService.claimPOAP as jest.Mock).mockResolvedValue({
      success: true,
      message: 'POAP claimed successfully',
      poapId: 'poap123',
      mintLink: 'https://poap.xyz/claim/hash0'
    });
    
    // Step 6: Mock the image upload response
    (poapService.poapService.uploadEventImage as jest.Mock).mockResolvedValue('https://poap.xyz/images/uploaded-123.png');
    
    // Test Step 1: Create a POAP event
    const eventRequestBody = {
      name: 'Test Event',
      description: 'Test Description',
      startDate: '2023-06-01',
      endDate: '2023-06-02',
      email: 'test@example.com',
      requestedCodes: 10,
      requestMintLinks: true,
      mintLinkQuantity: 5,
      imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    };
    
    const eventRequest = createMockRequest(
      'POST', 
      'https://example.com/api/poap/event',
      eventRequestBody
    );
    
    const eventResponse = await createEvent(eventRequest);
    const eventResponseData = await eventResponse.json();
    
    expect(eventResponseData.success).toBe(true);
    expect(eventResponseData.data?.eventId).toBe('event123');
    expect(eventResponseData.data?.mintLinks).toHaveLength(5);
    
    // Test Step 2: Get event details
    const getEventRequest = createMockRequest(
      'GET',
      'https://example.com/api/poap/event?id=event123'
    );
    
    const getEventResponse = await getEvent(getEventRequest);
    const getEventResponseData = await getEventResponse.json();
    
    expect(getEventResponseData.success).toBe(true);
    expect(getEventResponseData.data?.eventId).toBe('event123');
    
    // Test Step 3: Prepare a POAP claim with single frame
    const claimPrepRequestBody = {
      eventId: 'event123',
      address: '0x1234567890abcdef',
      frameData: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q=='
    };
    
    const claimPrepRequest = createMockRequest(
      'POST',
      'https://example.com/api/poap/claim',
      claimPrepRequestBody
    );
    
    const claimPrepResponse = await prepareClaimPOAP(claimPrepRequest);
    const claimPrepResponseData = await claimPrepResponse.json();
    
    expect(claimPrepResponseData.success).toBe(true);
    expect(claimPrepResponseData.data?.mintLink).toBeDefined();
    
    // Extract the claim ID from the mint link
    const mintLink = claimPrepResponseData.data?.mintLink;
    const url = new URL(mintLink);
    const claimId = url.searchParams.get('id');
    
    // Test Step 4: Claim the POAP
    const claimRequest = createMockRequest(
      'GET',
      `https://example.com/api/poap/claim?id=${claimId}&address=0x1234567890abcdef`
    );
    
    const claimResponse = await claimPOAP(claimRequest);
    const claimResponseData = await claimResponse.json();
    
    expect(claimResponseData.success).toBe(true);
    expect(claimResponseData.data?.poapId).toBeDefined();
    
    // Verify all service methods were called with correct parameters
    expect(poapService.poapService.createEvent).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Test Event',
      description: 'Test Description'
    }));
    
    expect(poapService.poapService.requestMintLinks).toHaveBeenCalledWith(
      'event123', 
      'secret123', 
      5
    );
    
    expect(poapService.poapService.getEventDetails).toHaveBeenCalledWith('event123');
    
    expect(poapService.poapService.checkMintLinkStatus).toHaveBeenCalled();
    
    expect(poapService.poapService.claimPOAP).toHaveBeenCalledWith(
      expect.any(String),
      '0x1234567890abcdef'
    );
  }, 30000); // 30 second timeout
  
  it('should handle errors in the POAP flow', async () => {
    // Mock service errors
    (poapService.poapService.createEvent as jest.Mock).mockRejectedValue(new Error('Failed to create event'));
    
    // Test event creation failure
    const eventRequestBody = {
      name: 'Test Event',
      description: 'Test Description'
    };
    
    const eventRequest = createMockRequest(
      'POST', 
      'https://example.com/api/poap/event',
      eventRequestBody
    );
    
    const eventResponse = await createEvent(eventRequest);
    const eventResponseData = await eventResponse.json();
    
    expect(eventResponseData.success).toBe(false);
    expect(eventResponseData.message).toBe('Failed to create POAP event');
    
    // Mock event not found
    (poapService.poapService.getEventDetails as jest.Mock).mockResolvedValue(null);
    
    // Test get event details with non-existent ID
    const getEventRequest = createMockRequest(
      'GET',
      'https://example.com/api/poap/event?id=nonexistent'
    );
    
    const getEventResponse = await getEvent(getEventRequest);
    const getEventResponseData = await getEventResponse.json();
    
    expect(getEventResponseData.success).toBe(false);
    expect(getEventResponseData.message).toBe('Event not found');
    
    // Mock mint link already claimed
    (poapService.poapService.checkMintLinkStatus as jest.Mock).mockResolvedValue(true);
    
    // Test claiming an already claimed POAP
    const claimRequest = createMockRequest(
      'GET',
      'https://example.com/api/poap/claim?id=claimed&address=0x1234567890abcdef'
    );
    
    const claimResponse = await claimPOAP(claimRequest);
    const claimResponseData = await claimResponse.json();
    
    expect(claimResponseData.success).toBe(false);
    expect(claimResponseData.message).toBe('This POAP has already been claimed');
  });
}); 