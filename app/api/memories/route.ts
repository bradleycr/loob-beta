import { NextRequest, NextResponse } from 'next/server';
import { AstraDB } from "@datastax/astra-db-ts";
import { IntentType } from '@/services/intentParser';

// Initialize AstraDB
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

// Helper function to get collection
async function getMessagesCollection() {
  return await astraDb.collection('messages');
}

// POST - Save a new memory
export async function POST(request: NextRequest) {
  try {
    const { userId, type, content, keywords, metadata } = await request.json();
    
    // Validate required fields
    if (!userId || !type || !content) {
      return NextResponse.json(
        { error: 'Missing required fields: userId, type, and content' },
        { status: 400 }
      );
    }
    
    // Validate type is a valid IntentType
    if (!['want-to-know', 'looking-for', 'something-else'].includes(type)) {
      return NextResponse.json(
        { error: 'Invalid type. Must be one of: want-to-know, looking-for, something-else' },
        { status: 400 }
      );
    }
    
    // Get the collection
    const collection = await getMessagesCollection();
    
    // Create memory document
    const memoryDoc = {
      userId,
      type: type as IntentType,
      content,
      keywords: keywords || [],
      createdAt: new Date().toISOString(),
      dataType: 'memory', // Use the same pattern as other entries
      source: 'immersive-recorder',
      isProcessed: false,
      metadata: metadata || {}
    };
    
    // Insert the memory
    const result = await collection.insertOne(memoryDoc);
    
    // Return success with the created memory ID
    return NextResponse.json({
      success: true,
      id: result.insertedId
    });
    
  } catch (error: any) {
    console.error('Error creating memory:', error);
    return NextResponse.json(
      { error: 'Failed to create memory', message: error.message },
      { status: 500 }
    );
  }
}

// GET - Retrieve memories for a user
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const type = searchParams.get('type');
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    
    // Validate userId
    if (!userId) {
      return NextResponse.json(
        { error: 'userId is required' },
        { status: 400 }
      );
    }
    
    // Build query
    const query: Record<string, any> = {
      userId,
      dataType: 'memory'
    };
    
    // Add type filter if provided
    if (type) {
      query.type = type;
    }
    
    // Get collection
    const collection = await getMessagesCollection();
    
    // Execute query
    const cursor = collection.find(query);
    const memories = await cursor.limit(limit).toArray();
    
    // Format memories for response
    const formattedMemories = memories.map(memory => ({
      id: memory._id,
      type: memory.type,
      content: memory.content,
      keywords: memory.keywords || [],
      createdAt: memory.createdAt,
      isProcessed: memory.isProcessed || false,
      metadata: memory.metadata || {}
    }));
    
    // Return memories
    return NextResponse.json(formattedMemories);
    
  } catch (error: any) {
    console.error('Error fetching memories:', error);
    return NextResponse.json(
      { error: 'Failed to fetch memories', message: error.message },
      { status: 500 }
    );
  }
} 