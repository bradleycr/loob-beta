import { POST, GET } from '../telegram/link-code/route';
import { astraDb } from '@/lib/astraDB';
import { NextRequest } from 'next/server';

// Mock AstraDB
jest.mock('@/lib/astraDB', () => ({
  astraDb: {
    collection: jest.fn(() => ({
      findOne: jest.fn(),
    }))
  }
}));

describe('Telegram Link Code API', () => {
  const mockCollection = {
    findOne: jest.fn()
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (astraDb.collection as jest.Mock).mockReturnValue(mockCollection);
  });

  describe('POST /api/telegram/link-code', () => {
    it('should return 400 if userId is missing', async () => {
      const request = new NextRequest('http://localhost/api/telegram/link-code', {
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

      const request = new NextRequest('http://localhost/api/telegram/link-code', {
        method: 'POST',
        body: JSON.stringify({ userId: 'non-existent-user' }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.success).toBe(false);
      expect(data.message).toBe('User not found');
    });

    it('should generate a code if user exists', async () => {
      mockCollection.findOne.mockResolvedValue({ _id: 'test-user', name: 'Test User' });

      const request = new NextRequest('http://localhost/api/telegram/link-code', {
        method: 'POST',
        body: JSON.stringify({ userId: 'test-user' }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.code).toBeDefined();
      expect(data.expiresAt).toBeDefined();
      expect(data.userId).toBe('test-user');
    });
  });

  describe('GET /api/telegram/link-code', () => {
    it('should return 400 if code is missing', async () => {
      const request = new NextRequest('http://localhost/api/telegram/link-code');

      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Code is required');
    });

    it('should return 404 if code is invalid', async () => {
      const request = new NextRequest('http://localhost/api/telegram/link-code?code=invalid-code');

      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Invalid or expired code');
    });

    it('should return 410 if code has expired', async () => {
      // Create a code first
      const request = new NextRequest('http://localhost/api/telegram/link-code', {
        method: 'POST',
        body: JSON.stringify({ userId: 'test-user' }),
      });
      
      mockCollection.findOne.mockResolvedValue({ _id: 'test-user', name: 'Test User' });
      const postResponse = await POST(request);
      const postData = await postResponse.json();
      
      // Simulate the code expiration
      const getRequest = new NextRequest(`http://localhost/api/telegram/link-code?code=${postData.code}`);
      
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

    it('should return user ID if code is valid', async () => {
      // Create a code first
      const request = new NextRequest('http://localhost/api/telegram/link-code', {
        method: 'POST',
        body: JSON.stringify({ userId: 'test-user' }),
      });
      
      mockCollection.findOne.mockResolvedValue({ _id: 'test-user', name: 'Test User' });
      const postResponse = await POST(request);
      const postData = await postResponse.json();
      
      // Verify the code
      const getRequest = new NextRequest(`http://localhost/api/telegram/link-code?code=${postData.code}`);
      const response = await GET(getRequest);
      const data = await response.json();
      
      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.userId).toBe('test-user');
      expect(data.message).toBe('Telegram account successfully linked');
    });
  });
}); 