import { NextRequest, NextResponse } from 'next/server';
import { POST, GET } from '../entries/route';
import * as astraDb from '../../lib/astraDB';

// Mock NextResponse
jest.mock('next/server', () => {
  const originalModule = jest.requireActual('next/server');
  return {
    ...originalModule,
    NextResponse: {
      ...originalModule.NextResponse,
      json: jest.fn().mockImplementation((body, options) => {
        return {
          status: options?.status || 200,
          body: JSON.stringify(body),
          json: async () => body
        };
      })
    }
  };
});

// Mock the request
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

describe('Entries API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/entries', () => {
    test('should create a new entry successfully', async () => {
      // Create mock request with entry data
      const mockRequest = createMockRequest('POST', {
        title: 'Test Entry',
        description: 'Test Description',
        offeringType: 'talent',
        tags: ['test', 'api'],
        createdBy: 'test-user-id',
        creatorPseudonym: 'TestUser'
      });

      // Call the POST handler
      const response = await POST(mockRequest);
      expect(response.status).toBe(201);

      // Parse the response body
      const responseData = await response.json();
      expect(responseData).toHaveProperty('_id');
      expect(responseData).toHaveProperty('message', 'Entry created successfully');

      // Get the collection that was used
      const entriesCollection = await astraDb.getCollection('entries');
      
      // Verify insertOne was called with the correct data
      expect(entriesCollection.insertOne).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Test Entry',
          description: 'Test Description',
          offeringType: 'talent',
          tags: ['test', 'api'],
          dataType: 'userEntry'
        })
      );
    });

    it('should return 400 if required fields are missing', async () => {
      // Create mock request with missing fields
      const mockRequest = {
        json: jest.fn().mockResolvedValue({
          // Missing title
          description: 'Test Description',
          offeringType: 'talent'
        })
      } as unknown as NextRequest;

      // Call the POST handler
      await POST(mockRequest);

      // Check if NextResponse.json was called with error
      expect(NextResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.stringContaining('required')
        }),
        expect.objectContaining({ status: 400 })
      );
    });

    it('should return 500 if database operation fails', async () => {
      // Mock collection to throw an error
      const entriesCollection = await astraDb.getCollection('entries');
      (entriesCollection.insertOne as jest.Mock).mockRejectedValueOnce(new Error('Database error'));

      // Create mock request
      const mockRequest = {
        json: jest.fn().mockResolvedValue({
          title: 'Test Entry',
          description: 'Test Description',
          offeringType: 'talent'
        })
      } as unknown as NextRequest;

      // Call the POST handler
      await POST(mockRequest);

      // Check if NextResponse.json was called with error
      expect(NextResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Failed to create entry'
        }),
        expect.objectContaining({ status: 500 })
      );
    });
  });

  describe('GET /api/entries', () => {
    it('should fetch entries successfully', async () => {
      // Create mock request with search params
      const mockRequest = {
        url: 'https://example.com/api/entries?offeringType=talent&limit=10'
      } as unknown as NextRequest;

      // Call the GET handler
      await GET(mockRequest);

      // Check if collection.find was called with correct query
      const entriesCollection = await astraDb.getCollection('entries');
      
      expect(entriesCollection.find).toHaveBeenCalledWith(expect.objectContaining({
        dataType: 'userEntry',
        offeringType: 'talent'
      }));

      // Check if NextResponse.json was called with entries
      expect(NextResponse.json).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            _id: 'test-id-1',
            title: 'Test Entry 1'
          }),
          expect.objectContaining({
            _id: 'test-id-2',
            title: 'Test Entry 2'
          })
        ])
      );
    });

    it('should handle errors during fetch', async () => {
      // Mock collection.find to throw an error
      const entriesCollection = await astraDb.getCollection('entries');
      (entriesCollection.find as jest.Mock).mockImplementationOnce(() => {
        throw new Error('Database error');
      });

      // Create mock request
      const mockRequest = {
        url: 'https://example.com/api/entries'
      } as unknown as NextRequest;

      // Call the GET handler
      await GET(mockRequest);

      // Check if NextResponse.json was called with error
      expect(NextResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Failed to fetch entries'
        }),
        expect.objectContaining({ status: 500 })
      );
    });
  });
}); 