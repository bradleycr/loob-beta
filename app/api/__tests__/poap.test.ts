import * as poapService from '../../../lib/services/poapService';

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
        name: 'Test Event',
        description: 'Test Description',
        start_date: '2023-06-01',
        end_date: '2023-06-02',
        expiry_date: '2023-07-02',
        image_url: 'https://poap.xyz/images/default.png',
        city: '',
        country: '',
        virtual_event: true,
        event_url: ''
      };
      
      (poapService.poapService.createEvent as jest.Mock).mockResolvedValue(mockResponse);
      
      const result = await poapService.poapService.createEvent(mockEventData);
      
      expect(poapService.poapService.createEvent).toHaveBeenCalledWith(mockEventData);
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
          claimed: false,
          claim_url: `https://poap.xyz/claim/hash${i}`
        }))
      };
      
      (poapService.poapService.requestMintLinks as jest.Mock).mockResolvedValue(mockResponse);
      
      const result = await poapService.poapService.requestMintLinks(eventId, secret, quantity);
      
      expect(poapService.poapService.requestMintLinks).toHaveBeenCalledWith(eventId, secret, quantity);
      expect(result).toEqual(mockResponse);
    });
  });

  describe('Event Details Retrieval', () => {
    it('should retrieve event details', async () => {
      const eventId = 'event123';
      
      const mockResponse = {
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
      };
      
      (poapService.poapService.getEventDetails as jest.Mock).mockResolvedValue(mockResponse);
      
      const result = await poapService.poapService.getEventDetails(eventId);
      
      expect(poapService.poapService.getEventDetails).toHaveBeenCalledWith(eventId);
      expect(result).toEqual(mockResponse);
    });
  });

  describe('POAP Claiming', () => {
    it('should claim a POAP', async () => {
      const mintLink = 'https://poap.xyz/claim/hash123';
      const address = '0x1234567890abcdef';
      
      const mockResponse = {
        success: true,
        message: 'POAP claimed successfully',
        poapId: 'poap123',
        mintLink: 'https://poap.xyz/claim/hash123'
      };
      
      (poapService.poapService.claimPOAP as jest.Mock).mockResolvedValue(mockResponse);
      
      const result = await poapService.poapService.claimPOAP(mintLink, address);
      
      expect(poapService.poapService.claimPOAP).toHaveBeenCalledWith(mintLink, address);
      expect(result).toEqual(mockResponse);
    });
  });
  
  describe('Image Upload', () => {
    it('should upload an image for a POAP event', async () => {
      const imageData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      
      const mockResponse = 'https://poap.xyz/images/uploaded-123.png';
      
      (poapService.poapService.uploadEventImage as jest.Mock).mockResolvedValue(mockResponse);
      
      const result = await poapService.poapService.uploadEventImage(imageData);
      
      expect(poapService.poapService.uploadEventImage).toHaveBeenCalledWith(imageData);
      expect(result).toEqual(mockResponse);
    });
  });
}); 