import { openai } from '../../../lib/openai-client';
import { NextResponse } from 'next/server';
import { astraDb } from '../../../lib/astradb';
import { authenticateMemoryRequest, canAccessMemoryUser } from '../../../lib/memoryAuth';
import { v4 as uuidv4 } from "uuid";

// Initialize OpenAI
export async function POST(req: Request) {
  try {
    const auth = await authenticateMemoryRequest(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { content, timestamp, userId: requestedUserId, pseudonym } = await req.json().catch(() => ({}));
    const userId = typeof requestedUserId === 'string' ? requestedUserId.trim() : (auth.actorId || '');
    const trimmedContent = typeof content === 'string' ? content.trim() : '';
    if (!userId || !trimmedContent) {
      return NextResponse.json(
        { error: 'User ID and content are required' },
        { status: 400 }
      );
    }
    if (!canAccessMemoryUser(auth, userId)) {
      return NextResponse.json({ error: 'You can only write your own memories' }, { status: 403 });
    }

    const messagesCollection = await astraDb.collection("messages");

    // Check for duplicate content first so a retried save stays idempotent.
    const existingMessage = await messagesCollection.findOne({
      userId,
      content: trimmedContent,
      type: "daily_dump"
    });

    if (existingMessage) {
      console.log("Duplicate daily dump detected. Skipping save.");
      return NextResponse.json({
        success: true,
        duplicate: true,
        messageId: existingMessage._id,
      });
    }

    // Generate an embedding when the configured model is available. Search and
    // the memory bank work from text, so a provider hiccup must not lose the write.
    let embedding: number[] | null = null;
    console.log("Generating embedding for daily dump...");
    try {
      const embeddingResponse = await openai.embeddings.create({
        model: process.env.LOOB_EMBEDDING_MODEL || "BAAI/bge-m3",
        input: trimmedContent,
      });
      embedding = embeddingResponse.data[0]?.embedding ?? null;
    } catch (embeddingError) {
      console.warn('Embedding unavailable; saving memory without a vector:', embeddingError);
    }

    const parsedDate = timestamp ? new Date(timestamp) : new Date();
    const createdAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    // Prepare the message document
    const messageData: Record<string, any> = {
      _id: uuidv4(),
      userId,  // Store userId explicitly
      sessionId: userId, // Keep sessionId for backward compatibility
      role: "user",
      content: trimmedContent,
      length: trimmedContent.length,
      createdAt,
      type: "daily_dump", // Explicitly mark as daily dump
      pseudonym,
      analysis: {
        mood: null,
        topics: [],
        actionItems: [],
        sentiment: null
      },
      metadata: {
        source: "loob",
        version: "1.0",
        hasEmbedding: Boolean(embedding)
      }
    };
    if (embedding) messageData.$vector = embedding;

    // Save to database
    await messagesCollection.insertOne(messageData);
    console.log(`Saved daily dump to DB (userId: ${userId})`);
    
    return NextResponse.json({ 
      success: true,
      messageId: messageData._id 
    });
  } catch (error) {
    console.error('Error saving daily dump:', error);
    return NextResponse.json(
      { error: 'Failed to save daily dump' },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  try {
    const auth = await authenticateMemoryRequest(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId')?.trim() || auth.actorId || '';

    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }
    if (!canAccessMemoryUser(auth, userId)) {
      return NextResponse.json({ error: 'You can only read your own memories' }, { status: 403 });
    }

    const messagesCollection = await astraDb.collection("messages");
    
    // Use find with options object instead of chaining limit
    const findOptions = {
      limit: 100 // Default limit to 100 records
    };
    
    // Use find to get all matching documents
    const cursor = messagesCollection.find({
      $and: [
        { userId }, // Match the specific userId
        { type: "daily_dump" } // Only get daily dumps
      ]
    }, findOptions);

    // Get all documents and sort in memory
    const dumps = await cursor.toArray();
    const sortedDumps = dumps.sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return dateB - dateA; // Sort in descending order
    });

    // Format the dumps for display
    const formattedDumps = sortedDumps.map(dump => ({
      id: dump._id,
      content: dump.content,
      createdAt: dump.createdAt,
      pseudonym: dump.pseudonym,
      analysis: dump.analysis || {},
      metadata: dump.metadata || {}
    }));

    return NextResponse.json(formattedDumps);
  } catch (error) {
    console.error('Error fetching daily dumps:', error);
    return NextResponse.json(
      { error: 'Failed to fetch daily dumps' },
      { status: 500 }
    );
  }
} 