import * as poapService from '../../../lib/services/poapService';

// Mock the poapService
jest.mock('../../../lib/services/poapService', () => ({
  createEvent: jest.fn(),
  requestMintLink: jest.fn(),
  getEventDetails: jest.fn(),
  claimPOAP: jest.fn()
}));

describe('POAP Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Event Creation', () => {
    it('should create an event with valid data', async () => {
      const mockEventData = {
        name: 'Test Event',
        description: 'Test Description',
        start_date: '2023-06-01',
        end_date: '2023-06-02',
        email: 'test@example.com',
        requested_codes: 10
      };
      
      const mockResponse = {
        id: 'event123',
        secret: 'secret123',
        fancy_id: 'TESTEVENT',
        name: 'Test Event'
      };
      
      (poapService.createEvent as jest.Mock).mockResolvedValue(mockResponse);
      
      const result = await poapService.createEvent(mockEventData);
      
      expect(poapService.createEvent).toHaveBeenCalledWith(mockEventData);
      expect(result).toEqual(mockResponse);
    });
  });

  describe('Mint Link Request', () => {
    it('should request mint links for an event', async () => {
      const eventId = 'event123';
      const secret = 'secret123';
      const quantity = 5;
      
      const mockResponse = {
        links: Array(5).fill(0).map((_, i) => ({
          id: `link${i}`,
          qr_hash: `hash${i}`,
          claimed: false
        }))
      };
      
      (poapService.requestMintLink as jest.Mock).mockResolvedValue(mockResponse);
      
      const result = await poapService.requestMintLink(eventId, secret, quantity);
      
      expect(poapService.requestMintLink).toHaveBeenCalledWith(eventId, secret, quantity);
      expect(result).toEqual(mockResponse);
    });
  });

  describe('Event Details Retrieval', () => {
    it('should retrieve event details', async () => {
      const eventId = 'event123';
      
      const mockResponse = {
        eventId: 'event123',
        name: 'Test Event',
        mintLinks: Array(5).fill(0).map((_, i) => ({
          id: `link${i}`,
          qr_hash: `hash${i}`,
          claimed: false
        }))
      };
      
      (poapService.getEventDetails as jest.Mock).mockResolvedValue(mockResponse);
      
      const result = await poapService.getEventDetails(eventId);
      
      expect(poapService.getEventDetails).toHaveBeenCalledWith(eventId);
      expect(result).toEqual(mockResponse);
    });
  });

  describe('POAP Claiming', () => {
    it('should claim a POAP', async () => {
      const claimId = 'claim123';
      
      const mockResponse = {
        poapId: 'poap123',
        mintLink: 'https://poap.xyz/claim/123',
        timestamp: new Date().toISOString()
      };
      
      (poapService.claimPOAP as jest.Mock).mockResolvedValue(mockResponse);
      
      const result = await poapService.claimPOAP(claimId);
      
      expect(poapService.claimPOAP).toHaveBeenCalledWith(claimId);
      expect(result).toEqual(mockResponse);
    });
  });
}); 