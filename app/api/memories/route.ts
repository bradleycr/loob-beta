import { NextResponse } from 'next/server';
import { astraDb } from '../../../lib/astraDB';

// Default user ID for universal pod memories
const DEFAULT_USER_ID = "7d42cc8c-fc3b-4314-82cc-8cfc3b5314d9";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');
    const source = searchParams.get('source');
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 100;
    
    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }

    // For testing purposes
    if (userId === 'test-user-id' && process.env.NODE_ENV === 'development') {
      // Generate mock memories
      const mockMemories = Array.from({ length: 5 }, (_, i) => ({
        id: `memory-${i}`,
        content: `This is a test memory #${i} from a ${i % 2 === 0 ? 'daily dump' : 'Omi device'}`,
        createdAt: new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString(), // each a day apart
        pseudonym: 'Test User',
        analysis: {
          mood: ['happy', 'reflective', 'calm', 'excited', 'curious'][i % 5],
          topics: [`topic-${i}-1`, `topic-${i}-2`],
          actionItems: i % 2 === 0 ? [`action-${i}-1`, `action-${i}-2`] : [],
          sentiment: i % 2 === 0 ? 'positive' : 'neutral'
        },
        metadata: {
          source: i % 2 === 0 ? 'daily_dump' : 'omi',
          version: '1.0',
          hasEmbedding: true
        }
      }));

      // Filter by source if specified
      const filteredMemories = source 
        ? mockMemories.filter(memory => memory.metadata.source === source)
        : mockMemories;

      return NextResponse.json(filteredMemories);
    }

    const messagesCollection = await astraDb.collection("messages");
    
    // Build the query based on parameters
    const query: any = {};
    
    // Base query to fetch both user-specific memories AND universal pod memories
    query.$or = [
      // The user's own memories
      { userId },
      // Universal pod memories (from Omi)
      { 
        userId: DEFAULT_USER_ID,
        "metadata.universalPodMemory": true
      }
    ];
    
    // Initial $and array for additional filters
    const andConditions = [];
    
    // Include memories from all allowed types
    andConditions.push({
      $or: [
        { type: "daily_dump" },
        { type: "omi_memory" },
        // Handle legacy documents that might not have a type field
        { $and: [{ content: { $exists: true } }, { type: { $exists: false } }] }
      ]
    });
    
    // Filter by source if specified
    if (source) {
      andConditions.push({ "metadata.source": source });
    }
    
    // Add the $and conditions if we have any
    if (andConditions.length > 0) {
      query.$and = andConditions;
    }
    
    console.log('Memory query:', JSON.stringify(query, null, 2));

    // Update how we query the database
    // Instead of chaining .limit() which seems to not be supported anymore
    const findOptions = {
      limit: limit
    };

    try {
      // Use find with options instead of chaining
      const cursor = messagesCollection.find(query, findOptions);
      
      // Get all documents and sort in memory
      const memories = await cursor.toArray();
      
      if (!memories || !Array.isArray(memories)) {
        console.error('Invalid memories response from DB:', memories);
        return NextResponse.json(
          { error: 'Invalid response from database' },
          { status: 500 }
        );
      }
      
      console.log(`Found ${memories.length} memories for user ${userId}`);
      
      // Filter out duplicates by content
      const uniqueMemories = Array.from(
        memories.reduce((map, memory) => {
          // Use content as key for detecting duplicates
          // If we already have this content, only keep the newer one
          if (!map.has(memory.content) || new Date(memory.createdAt) > new Date(map.get(memory.content).createdAt)) {
            map.set(memory.content, memory);
          }
          return map;
        }, new Map()).values()
      );
      
      console.log(`Filtered to ${uniqueMemories.length} unique memories after removing duplicates`);
      
      // Sort by date after removing duplicates
      const sortedMemories = uniqueMemories.sort((a, b) => {
        const dateA = new Date(a.createdAt).getTime();
        const dateB = new Date(b.createdAt).getTime();
        return dateB - dateA; // Sort in descending order
      });

      // Format the memories for display
      const formattedMemories = sortedMemories.map(memory => ({
        id: memory._id,
        content: memory.content,
        createdAt: memory.createdAt,
        pseudonym: memory.pseudonym || 'User',
        analysis: memory.analysis || {},
        metadata: memory.metadata || {
          source: memory.type || 'daily_dump',
          version: '1.0',
          hasEmbedding: !!memory.$vector
        }
      }));

      return NextResponse.json(formattedMemories);
    } catch (dbError) {
      console.error('Database query error:', dbError);
      return NextResponse.json(
        { error: 'Database query failed: ' + (dbError.message || 'Unknown error') },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('Error fetching memories:', error);
    return NextResponse.json(
      { error: 'Failed to fetch memories' },
      { status: 500 }
    );
  }
} 