import { POST, GET } from '../omi-webhook/route';
import { astraDb } from '@/lib/astraDB';
import { NextRequest } from 'next/server';
import { OpenAI } from 'openai';

// Mock dependencies
jest.mock('@/lib/astraDB', () => ({
  astraDb: {
    collection: jest.fn(() => ({
      insertOne: jest.fn().mockResolvedValue({ insertedId: 'mock-id' }),
    }))
  }
}));

jest.mock('openai', () => {
  return {
    OpenAI: jest.fn().mockImplementation(() => {
      return {
        embeddings: {
          create: jest.fn().mockResolvedValue({
            data: [{ embedding: [0.1, 0.2, 0.3] }],
          }),
        },
        chat: {
          completions: {
            create: jest.fn().mockResolvedValue({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      title: 'Mock Title',
                      topics: ['topic1', 'topic2'],
                      mood: 'positive',
                      actionItems: ['action1', 'action2'],
                    }),
                  },
                },
              ],
            }),
          },
        },
      };
    }),
  };
});

// Mock environment variables
const originalEnv = process.env;
beforeEach(() => {
  jest.resetModules();
  process.env = { ...originalEnv, OPENAI_API_KEY: 'mock-api-key' };
});

afterAll(() => {
  process.env = originalEnv;
});

describe('Omi Webhook API', () => {
  const mockCollection = {
    insertOne: jest.fn().mockResolvedValue({ insertedId: 'mock-id' }),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (astraDb.collection as jest.Mock).mockReturnValue(mockCollection);
  });

  describe('GET /api/omi-webhook', () => {
    it('should return API documentation', async () => {
      const request = new NextRequest('http://localhost/api/omi-webhook');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.name).toBe('Omi Webhook API');
      expect(data.description).toBeDefined();
      expect(data.usage).toBeDefined();
    });
  });

  describe('POST /api/omi-webhook', () => {
    it('should return 400 if userId is missing', async () => {
      const request = new NextRequest('http://localhost/api/omi-webhook?', {
        method: 'POST',
        body: JSON.stringify({}),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Missing required parameter: userId');
    });

    it('should return 400 if required memory data is missing', async () => {
      const request = new NextRequest('http://localhost/api/omi-webhook?userId=test-user', {
        method: 'POST',
        body: JSON.stringify({}),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Invalid memory data: missing required fields');
    });

    it('should process valid memory data and return success', async () => {
      const validMemoryData = {
        transcript_segments: [
          { text: 'This is a test memory' },
          { text: 'with multiple segments' },
        ],
        created_at: new Date().toISOString(),
        metadata: {
          device_id: 'test-device',
          location: 'home',
        },
      };

      const request = new NextRequest('http://localhost/api/omi-webhook?userId=test-user', {
        method: 'POST',
        body: JSON.stringify(validMemoryData),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.messageId).toBeDefined();
      
      // Verify OpenAI API was called
      expect(OpenAI).toHaveBeenCalledWith({ apiKey: 'mock-api-key' });
      
      // Verify data was stored in the database
      expect(astraDb.collection).toHaveBeenCalledWith('messages');
      expect(mockCollection.insertOne).toHaveBeenCalled();
      
      // Check the stored document structure
      const storedDoc = mockCollection.insertOne.mock.calls[0][0];
      expect(storedDoc._id).toBeDefined();
      expect(storedDoc.userId).toBe('test-user');
      expect(storedDoc.content).toBe('This is a test memory with multiple segments');
      expect(storedDoc.createdAt).toBeDefined();
      expect(storedDoc.type).toBe('omi_memory');
      expect(storedDoc.analysis).toBeDefined();
      expect(storedDoc.metadata).toEqual(validMemoryData.metadata);
    });

    it('should return 400 if transcript is empty', async () => {
      const invalidMemoryData = {
        transcript_segments: [],
        created_at: new Date().toISOString(),
        metadata: {
          device_id: 'test-device',
        },
      };

      const request = new NextRequest('http://localhost/api/omi-webhook?userId=test-user', {
        method: 'POST',
        body: JSON.stringify(invalidMemoryData),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Invalid memory data: transcript is empty');
    });

    it('should handle errors during processing', async () => {
      // Mock a failure in the database
      mockCollection.insertOne.mockRejectedValueOnce(new Error('Database error'));

      const validMemoryData = {
        transcript_segments: [
          { text: 'This is a test memory' },
        ],
        created_at: new Date().toISOString(),
        metadata: {
          device_id: 'test-device',
        },
      };

      const request = new NextRequest('http://localhost/api/omi-webhook?userId=test-user', {
        method: 'POST',
        body: JSON.stringify(validMemoryData),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.success).toBe(false);
      expect(data.message).toBe('Error processing memory');
    });
  });
}); 