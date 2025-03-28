import { POST, GET } from '../omi-auth/route';
import { astraDb } from '@/lib/astradb';
import { NextRequest } from 'next/server';

// Mock AstraDB
jest.mock('@/lib/astradb', () => ({
  astraDb: {
    collection: jest.fn(() => ({
      findOne: jest.fn(),
    }))
  }
}));

describe('Omi Auth API', () => {
  const mockCollection = {
    findOne: jest.fn()
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (astraDb.collection as jest.Mock).mockReturnValue(mockCollection);
  });

  describe('POST /api/omi-auth', () => {
    it('should return 400 if userId is missing', async () => {
      const request = new NextRequest('http://localhost/api/omi-auth', {
        method: 'POST',
        body: JSON.stringify({}),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.message).toBe('User ID is required');
    });

    it('should return 404 if user is not found', async () => {
      mockCollection.findOne.mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/omi-auth', {
        method: 'POST',
        body: JSON.stringify({ userId: 'non-existent-user' }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.success).toBe(false);
      expect(data.message).toBe('User not found');
    });

    it('should generate a token if user exists', async () => {
      mockCollection.findOne.mockResolvedValue({ _id: 'test-user', name: 'Test User' });

      const request = new NextRequest('http://localhost/api/omi-auth', {
        method: 'POST',
        body: JSON.stringify({ userId: 'test-user' }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.token).toBeDefined();
      expect(data.expiresAt).toBeDefined();
      expect(data.userId).toBe('test-user');
    });
  });

  describe('GET /api/omi-auth', () => {
    it('should return 400 if token is missing', async () => {
      const request = new NextRequest('http://localhost/api/omi-auth');

      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Token is required');
    });

    it('should return 404 if token is invalid', async () => {
      const request = new NextRequest('http://localhost/api/omi-auth?token=invalid-token');

      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Invalid or expired token');
    });

    it('should return 410 if token has expired', async () => {
      // Create an expired token in the route's internal storage
      const request = new NextRequest('http://localhost/api/omi-auth', {
        method: 'POST',
        body: JSON.stringify({ userId: 'test-user' }),
      });
      
      mockCollection.findOne.mockResolvedValue({ _id: 'test-user', name: 'Test User' });
      const postResponse = await POST(request);
      const postData = await postResponse.json();
      
      // Manually expire the token by manipulating the expiresAt value
      // Note: This is a bit of a hack since we can't easily access the token map
      // In a real test, we might need to expose the token map or mock time
      
      // For now, we'll simulate the 410 response
      const getRequest = new NextRequest(`http://localhost/api/omi-auth?token=${postData.token}`);
      
      // Monkey-patch the Date constructor to return a future date
      const RealDate = global.Date;
      const mockDate = new Date();
      mockDate.setHours(mockDate.getHours() + 1); // 1 hour in the future
      
      // @ts-ignore - overriding Date
      global.Date = class extends RealDate {
        constructor() {
          super();
          return mockDate;
        }
        
        static now() {
          return mockDate.getTime();
        }
      };
      
      const response = await GET(getRequest);
      const data = await response.json();
      
      // Restore original Date
      global.Date = RealDate;
      
      expect(response.status).toBe(410);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Code has expired');
    });
  });
}); 