import { NextResponse } from 'next/server';
import { astraDb } from '../../../lib/astradb';
import type { Doc } from '../../../lib/db';
import { authenticateMemoryRequest, canAccessMemoryUser } from '../../../lib/memoryAuth';

// Default user ID for universal Omi memories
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

    const auth = await authenticateMemoryRequest(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!canAccessMemoryUser(auth, userId)) {
      return NextResponse.json({ error: 'You can only read your own memories' }, { status: 403 });
    }

    const messagesCollection = await astraDb.collection("messages");
    
    // Build the query based on parameters
    // More robust query structure to capture all memory types
    const query: any = {
      $or: [
        // User's own memories
        { userId: userId },
        
        // Universal Omi memories
        { 
          userId: DEFAULT_USER_ID,
          "metadata.universalOmiMemory": true
        },
        
        // Legacy format support - sessionId was used instead of userId in older records
        {
          sessionId: userId,
          userId: { $exists: false }
        }
      ]
    };
    
    // Add type filters to include all memory sources
    if (!source) {
      // If no specific source requested, include all valid memory types
      query.$and = [
        {
          $or: [
            // Explicit type fields
            { type: "daily_dump" },
            { type: "omi_memory" },
            { type: "memory" },
            { type: "loob" },
            
            // Legacy format with source in metadata
            { "metadata.source": "daily_dump" },
            { "metadata.source": "omi" },
            { "metadata.source": "memory" },
            { "metadata.source": "loob" },
            
            // Legacy records without type
            { 
              $and: [
                { content: { $exists: true } },
                { 
                  $or: [
                    { type: { $exists: false } },
                    { type: null }
                  ]
                }
              ]
            }
          ]
        }
      ];
    } else {
      // If specific source requested, filter by that source
      if (source === 'loob') {
        // For loob source, include both 'loob', 'memory', and 'daily_dump' as they're all the same concept
        query.$and = [
          {
            $or: [
              { type: "daily_dump" },
              { type: "memory" },
              { type: "loob" },
              { "metadata.source": "daily_dump" },
              { "metadata.source": "memory" },
              { "metadata.source": "loob" }
            ]
          }
        ];
      } else {
        // For other sources (like 'omi'), use the standard filter
        query.$and = [
          {
            $or: [
              { type: source },
              { "metadata.source": source }
            ]
          }
        ];
      }
    }
    
    console.log('Memory query:', JSON.stringify(query, null, 2));

    // Query the database with appropriate options
    // AstraDB JSON API can only return at most 20 documents with sort
    const findOptions = {
      limit: Math.min(limit, 20), // Ensure limit is at most 20 when using sort
    };

    try {
      // Use find with options instead of chaining
      const cursor = messagesCollection.find(query, findOptions);
      
      // Get all documents
      const memories: Doc[] = await cursor.toArray();
      
      if (!memories || !Array.isArray(memories)) {
        console.error('Invalid memories response from DB:', memories);
        return NextResponse.json(
          { error: 'Invalid response from database' },
          { status: 500 }
        );
      }
      
      // If we need more documents, fetch them without sorting and merge
      if (limit > 20) {
        try {
          // Additional fetch without sort to get more records
          const moreDocsCursor = messagesCollection.find(query, { limit: limit - 20 });
          const moreDocs = await moreDocsCursor.toArray();
          
          if (Array.isArray(moreDocs) && moreDocs.length > 0) {
            memories.push(...moreDocs);
          }
        } catch (additionalFetchError) {
          console.warn('Warning: Failed to fetch additional memories:', additionalFetchError);
          // Continue with what we have rather than failing completely
        }
      }
      
      console.log(`Found ${memories.length} memories for user ${userId}`);
      
      // Filter out duplicates by content
      const uniqueMemories: Doc[] = Array.from(
        memories.reduce((map: Map<string, Doc>, memory: Doc) => {
          // Use content as key for detecting duplicates
          // If we already have this content, only keep the newer one
          if (!map.has(memory.content) || new Date(memory.createdAt) > new Date(map.get(memory.content)!.createdAt)) {
            map.set(memory.content, memory);
          }
          return map;
        }, new Map()).values()
      );
      
      console.log(`Filtered to ${uniqueMemories.length} unique memories after removing duplicates`);
      
      // Sort by date after removing duplicates (manual sort since DB sort is limited)
      const sortedMemories = uniqueMemories.sort((a: Doc, b: Doc) => {
        const dateA = new Date(a.createdAt || a.timestamp || Date.now()).getTime();
        const dateB = new Date(b.createdAt || b.timestamp || Date.now()).getTime();
        return dateB - dateA; // Sort in descending order
      });

      // Format the memories for display with better handling of legacy formats
      const formattedMemories = sortedMemories.map((memory: Doc) => {
        // Extract source from either type or metadata.source
        let source = memory.type || (memory.metadata?.source) || 'unknown';
        
        // Normalize the source to either 'loob' or 'omi'
        if (source === 'daily_dump' || source === 'memory' || source === 'loob') {
          source = 'loob';
        } else if (source === 'omi_memory' || source === 'omi') {
          source = 'omi';
        }
        
        return {
          id: memory._id,
          content: memory.content,
          createdAt: memory.createdAt || memory.timestamp || new Date().toISOString(),
          pseudonym: memory.pseudonym || 'User',
          analysis: memory.analysis || {},
          metadata: {
            ...(memory.metadata || {}),
            source: source,
            version: memory.metadata?.version || '1.0',
            hasEmbedding: !!memory.$vector,
            formatVersion: memory.metadata?.formatVersion || 'v1',
            hasSpeakers: memory.metadata?.hasSpeakers || false,
            originalData: memory.metadata?.originalData || {}
          }
        };
      });

      return NextResponse.json(formattedMemories);
    } catch (dbError) {
      console.error('Database query error:', dbError);
      return NextResponse.json(
        { error: 'Database query failed: ' + ((dbError as Error).message || 'Unknown error') },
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

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const userId = searchParams.get('userId');

    if (!id || !userId) {
      return NextResponse.json({ error: 'Memory id and userId are required' }, { status: 400 });
    }

    const auth = await authenticateMemoryRequest(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!canAccessMemoryUser(auth, userId)) {
      return NextResponse.json({ error: 'You can only delete your own memories' }, { status: 403 });
    }

    const messages = await astraDb.collection('messages');
    // Scope the delete to the owner so one user can never remove another's memory.
    const result = await messages.deleteOne({ _id: id, userId });
    if (!result?.deletedCount) {
      return NextResponse.json({ error: 'Memory not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, id });
  } catch (error: any) {
    console.error('Error deleting memory:', error);
    return NextResponse.json(
      { error: 'Failed to delete memory', message: error?.message },
      { status: 500 },
    );
  }
}

/**
 * Save a single memory for a user. Used by the chat companion's "remember this"
 * flow and the immersive recorder (which previously posted here with no handler).
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const userId: string = body.userId || body.sessionId || '';
    const content: string = typeof body.content === 'string' ? body.content.trim() : '';

    if (!userId) {
      return NextResponse.json({ error: 'Missing required field: userId' }, { status: 400 });
    }
    if (!content) {
      return NextResponse.json({ error: 'Missing required field: content' }, { status: 400 });
    }

    const auth = await authenticateMemoryRequest(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!canAccessMemoryUser(auth, userId)) {
      return NextResponse.json({ error: 'You can only save memories to your own account' }, { status: 403 });
    }

    const messages = await astraDb.collection('messages');

    const existing = await messages.findOne({ userId, content, type: { $in: ['memory', 'daily_dump'] } });
    if (existing) {
      return NextResponse.json({ id: existing._id || existing.id, duplicate: true });
    }

    const now = body.createdAt ? new Date(body.createdAt) : new Date();
    const doc = {
      _id: crypto.randomUUID(),
      userId,
      sessionId: userId,
      role: 'user',
      content,
      length: content.length,
      createdAt: now,
      timestamp: now.toISOString(),
      type: body.type === 'omi_memory' || body.type === 'daily_dump' ? body.type : 'memory',
      pseudonym: body.pseudonym,
      analysis: body.analysis || { mood: null, topics: [], actionItems: [], sentiment: null },
      metadata: {
        ...(body.metadata && typeof body.metadata === 'object' ? body.metadata : {}),
        source: 'loob',
        version: '1.0',
        hasEmbedding: !!body.$vector,
      },
      ...(body.$vector ? { $vector: body.$vector } : {}),
    };

    await messages.insertOne(doc);

    return NextResponse.json({ success: true, id: doc._id, createdAt: doc.timestamp });
  } catch (error: any) {
    console.error('Error saving memory:', error);
    return NextResponse.json(
      { error: 'Failed to save memory', message: error?.message },
      { status: 500 },
    );
  }
}
