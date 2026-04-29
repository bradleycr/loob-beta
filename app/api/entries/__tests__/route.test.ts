import { NextRequest } from 'next/server';
import { POST, GET } from '../route';
import * as astraDb from '../../../../lib/astradb';
import * as supabaseModule from '../../../../lib/supabase/client';

// Mock the NextRequest
const createMockRequest = (method: string, body?: any, searchParams?: Record<string, string>) => {
  const request = {
    method,
    json: jest.fn().mockResolvedValue(body || {}),
    nextUrl: {
      searchParams: new URLSearchParams()
    }
  } as unknown as NextRequest;

  if (searchParams) {
    Object.entries(searchParams).forEach(([key, value]) => {
      request.nextUrl.searchParams.set(key, value);
    });
  }

  return request;
};

// Mock the Response constructor globally
global.Response = class MockResponse {
  body: any;
  status: number;
  statusText: string;
  headers: Headers;

  constructor(body: any, options?: ResponseInit) {
    this.body = body;
    this.status = options?.status || 200;
    this.statusText = options?.statusText || '';
    this.headers = new Headers(options?.headers);
  }

  json() {
    return Promise.resolve(JSON.parse(this.body));
  }
} as unknown as typeof Response;

// Mock the astra client
jest.mock('../../../../lib/astradb', () => ({
  getCollection: jest.fn().mockImplementation((collectionName) => {
    return Promise.resolve({
      find: jest.fn().mockResolvedValue({
        data: [
          {
            _id: 'entry-1',
            title: 'Test Entry 1',
            description: 'Test Description 1',
            offeringType: 'talent',
            userId: 'user-1',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            photoUrls: ['https://test-url.com/image1.jpg'],
            tags: ['test', 'talent']
          },
          {
            _id: 'entry-2',
            title: 'Test Entry 2',
            description: 'Test Description 2',
            offeringType: 'venue',
            userId: 'user-2',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            photoUrls: ['https://test-url.com/image2.jpg'],
            tags: ['test', 'venue']
          }
        ]
      }),
      insertOne: jest.fn().mockResolvedValue({
        insertedId: 'new-entry-id'
      }),
      findOne: jest.fn().mockResolvedValue({
        _id: 'entry-1',
        title: 'Test Entry 1',
        description: 'Test Description 1',
        offeringType: 'talent',
        userId: 'user-1',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        photoUrls: ['https://test-url.com/image1.jpg'],
        tags: ['test', 'talent']
      })
    });
  })
}));

// Mock the supabase client
jest.mock('../../../../lib/supabase/client', () => ({
  supabase: {
    auth: {
      getUser: jest.fn().mockResolvedValue({
        data: {
          user: {
            id: 'test-user-id',
            user_metadata: {
              pseudonym: 'TestUser',
              email: 'test@example.com'
            }
          }
        },
        error: null
      })
    }
  }
}));

// Mock next/server
jest.mock('next/server', () => {
  return {
    NextResponse: {
      json: jest.fn((data, options) => {
        return new Response(JSON.stringify(data), options);
      })
    },
    NextRequest: jest.fn()
  };
});

describe('Entries API Route', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/entries', () => {
    test('creates a new entry successfully', async () => {
      const mockRequest = createMockRequest('POST', {
        title: 'New Test Entry',
        description: 'New Test Description',
        offeringType: 'talent',
        photoUrls: ['https://test-url.com/image.jpg'],
        tags: ['test', 'new'],
        location: {
          display_name: 'Test Location',
          lat: '52.5200',
          lon: '13.4050'
        }
      });

      const response = await POST(mockRequest);
      expect(response.status).toBe(201);

      const responseData = await response.json();
      expect(responseData).toHaveProperty('_id', 'new-entry-id');
      expect(responseData).toHaveProperty('message', 'Entry created successfully');

      // Verify that insertOne was called with the correct data
      const entriesCollection = await astraDb.getCollection('entries');
      
      expect(entriesCollection.insertOne).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'New Test Entry',
          description: 'New Test Description',
          offeringType: 'talent',
          photoUrls: ['https://test-url.com/image.jpg'],
          tags: ['test', 'new'],
          userId: 'test-user-id',
          location: {
            display_name: 'Test Location',
            lat: '52.5200',
            lon: '13.4050'
          },
          createdAt: expect.any(String),
          updatedAt: expect.any(String)
        })
      );
    });

    test('returns 400 for missing required fields', async () => {
      const mockRequest = createMockRequest('POST', {
        // Missing title and offeringType
        description: 'New Test Description'
      });

      const response = await POST(mockRequest);
      expect(response.status).toBe(400);

      const responseData = await response.json();
      expect(responseData).toHaveProperty('error');
      expect(responseData.error).toContain('Required fields missing');
    });

    test('returns 401 for unauthenticated requests', async () => {
      // Mock supabase to return no user
      (supabaseModule.supabase.auth.getUser as jest.Mock).mockResolvedValueOnce({
        data: { user: null },
        error: { message: 'User not authenticated' }
      });

      const mockRequest = createMockRequest('POST', {
        title: 'New Test Entry',
        description: 'New Test Description',
        offeringType: 'talent'
      });

      const response = await POST(mockRequest);
      expect(response.status).toBe(401);

      const responseData = await response.json();
      expect(responseData).toHaveProperty('error', 'Unauthorized');
    });

    test('returns 500 for database errors', async () => {
      // Mock database error
      const entriesCollection = await astraDb.getCollection('entries');
      (entriesCollection.insertOne as jest.Mock).mockRejectedValueOnce(new Error('Database error'));

      const mockRequest = createMockRequest('POST', {
        title: 'New Test Entry',
        description: 'New Test Description',
        offeringType: 'talent',
        photoUrls: ['https://test-url.com/image.jpg']
      });

      const response = await POST(mockRequest);
      expect(response.status).toBe(500);

      const responseData = await response.json();
      expect(responseData).toHaveProperty('error', 'Failed to create entry');
    });
  });

  describe('GET /api/entries', () => {
    test('fetches all entries successfully', async () => {
      const mockRequest = createMockRequest('GET');

      const response = await GET(mockRequest);
      expect(response.status).toBe(200);

      const responseData = await response.json();
      expect(responseData).toHaveLength(2);
      expect(responseData[0]).toHaveProperty('_id', 'entry-1');
      expect(responseData[1]).toHaveProperty('_id', 'entry-2');
    });

    test('filters entries by offeringType', async () => {
      const mockRequest = createMockRequest('GET', undefined, { offeringType: 'talent' });

      // Mock the find method to return filtered results
      const entriesCollection = await astraDb.getCollection('entries');
      (entriesCollection.find as jest.Mock).mockResolvedValueOnce({
        data: [
          {
            _id: 'entry-1',
            title: 'Test Entry 1',
            description: 'Test Description 1',
            offeringType: 'talent',
            userId: 'user-1',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            photoUrls: ['https://test-url.com/image1.jpg'],
            tags: ['test', 'talent']
          }
        ]
      });

      const response = await GET(mockRequest);
      expect(response.status).toBe(200);

      const responseData = await response.json();
      expect(responseData).toHaveLength(1);
      expect(responseData[0]).toHaveProperty('offeringType', 'talent');

      // Verify that find was called with the correct filter
      expect(entriesCollection.find).toHaveBeenCalledWith({
        filter: { offeringType: 'talent' }
      });
    });

    test('filters entries by userId', async () => {
      const mockRequest = createMockRequest('GET', undefined, { userId: 'user-1' });

      // Mock the find method to return filtered results
      const entriesCollection = await astraDb.getCollection('entries');
      (entriesCollection.find as jest.Mock).mockResolvedValueOnce({
        data: [
          {
            _id: 'entry-1',
            title: 'Test Entry 1',
            description: 'Test Description 1',
            offeringType: 'talent',
            userId: 'user-1',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            photoUrls: ['https://test-url.com/image1.jpg'],
            tags: ['test', 'talent']
          }
        ]
      });

      const response = await GET(mockRequest);
      expect(response.status).toBe(200);

      const responseData = await response.json();
      expect(responseData).toHaveLength(1);
      expect(responseData[0]).toHaveProperty('userId', 'user-1');

      // Verify that find was called with the correct filter
      expect(entriesCollection.find).toHaveBeenCalledWith({
        filter: { userId: 'user-1' }
      });
    });

    test('filters entries by loobricateId', async () => {
      const mockRequest = createMockRequest('GET', undefined, { loobricateId: 'loobricate-1' });

      // Mock the find method to return filtered results
      const entriesCollection = await astraDb.getCollection('entries');
      (entriesCollection.find as jest.Mock).mockResolvedValueOnce({
        data: [
          {
            _id: 'entry-1',
            title: 'Test Entry 1',
            description: 'Test Description 1',
            offeringType: 'talent',
            userId: 'user-1',
            loobricateId: 'loobricate-1',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            photoUrls: ['https://test-url.com/image1.jpg'],
            tags: ['test', 'talent']
          }
        ]
      });

      const response = await GET(mockRequest);
      expect(response.status).toBe(200);

      const responseData = await response.json();
      expect(responseData).toHaveLength(1);
      expect(responseData[0]).toHaveProperty('loobricateId', 'loobricate-1');

      // Verify that find was called with the correct filter
      expect(entriesCollection.find).toHaveBeenCalledWith({
        filter: { loobricateId: 'loobricate-1' }
      });
    });

    test('returns 500 for database errors', async () => {
      // Mock database error
      const entriesCollection = await astraDb.getCollection('entries');
      (entriesCollection.find as jest.Mock).mockRejectedValueOnce(new Error('Database error'));

      const mockRequest = createMockRequest('GET');

      const response = await GET(mockRequest);
      expect(response.status).toBe(500);

      const responseData = await response.json();
      expect(responseData).toHaveProperty('error', 'Failed to fetch entries');
    });
  });
}); 