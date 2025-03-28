import { NextResponse } from 'next/server';
import { astraDb } from '@/lib/astradb';
import OpenAI from "openai";
import { v4 as uuidv4 } from "uuid";

// Initialize OpenAI
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * Webhook endpoint for Omi integration
 * This endpoint handles both memory creation and real-time transcript processing
 * from the Omi device and stores the data in the database.
 */
export async function POST(req: Request) {
  try {
    console.log('Received webhook request from Omi');
    
    // Get the uid and session_id from the query parameters
    const { searchParams } = new URL(req.url);
    const uid = searchParams.get('uid');
    const sessionId = searchParams.get('session_id');
    
    console.log('UID from query params:', uid);
    if (sessionId) console.log('Session ID from query params:', sessionId);
    
    if (!uid) {
      console.error('Missing uid in query parameters');
      return NextResponse.json({ 
        success: false, 
        message: 'uid is required in query parameters'
      }, { status: 400 });
    }

    // Parse the JSON body first
    const body = await req.json();
    
    // Determine if this is a real-time transcript or a memory creation request
    const isRealTimeTranscript = sessionId && Array.isArray(body) && body.length > 0 && body[0].text;
    
    if (isRealTimeTranscript) {
      return handleRealTimeTranscript(uid, sessionId, body);
    } else {
      return handleMemoryCreation(uid, body);
    }
  } catch (error) {
    console.error('Error processing webhook:', error);
    return NextResponse.json({ 
      success: false, 
      message: 'Internal server error processing Omi data',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

/**
 * Handles memory creation from Omi
 * @param uid The user ID from Omi
 * @param memoryData The memory data from Omi
 * @returns NextResponse with the result
 */
async function handleMemoryCreation(uid: string, memoryData: any) {
  console.log('Processing memory creation request');
  console.log('Memory data received with structure:', Object.keys(memoryData).join(', '));
  
  // Basic validation for the Omi format
  if (!memoryData || !memoryData.created_at || !Array.isArray(memoryData.transcript_segments)) {
    console.error('Invalid memory data - missing required fields');
    console.error('Required fields: created_at and transcript_segments array');
    return NextResponse.json({ 
      success: false, 
      message: 'Invalid memory data: missing required fields'
    }, { status: 400 });
  }

  // Look up the user by omiUid
  console.log('Looking up user by Omi UID:', uid);
  const usersCollection = await astraDb.collection("usersandloobricates");
  const user = await usersCollection.findOne({ 
    dataType: "userAccount",
    omiUid: uid 
  });
  
  console.log('User lookup result:', user ? `Found user: ${user.pseudonym || user._id}` : 'No user found');

  if (!user) {
    console.error('No user found for Omi UID:', uid);
    return NextResponse.json({ 
      success: false, 
      message: 'No Loob account linked with this Omi account' 
    }, { status: 404 });
  }

  const userId = user._id;
  console.log('Processing memory for user ID:', userId);

  // Process transcript segments
  let fullTranscript = "";
  let hasSpeakerInfo = false;

  if (memoryData.transcript_segments && Array.isArray(memoryData.transcript_segments)) {
    console.log(`Processing ${memoryData.transcript_segments.length} transcript segments`);
    fullTranscript = memoryData.transcript_segments
      .map((segment: any) => {
        if (segment.speaker) {
          hasSpeakerInfo = true;
          return `${segment.speaker}: ${segment.text}`;
        }
        return segment.text;
      })
      .join("\n");
  }

  // Get embedding for the transcript
  let embedding = null;
  try {
    console.log('Generating embedding for transcript');
    const embeddingResponse = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: fullTranscript,
    });
    embedding = embeddingResponse.data[0].embedding;
    console.log('Embedding generated successfully');
  } catch (error) {
    console.error('Error generating embedding:', error);
    // Continue without embedding
  }

  // Use structured data from Omi
  console.log('Processing structured data from Omi');
  const analysis = {
    title: memoryData.structured?.title || "Omi Memory",
    overview: memoryData.structured?.overview || null,
    category: memoryData.structured?.category || null,
    actionItems: memoryData.structured?.action_items?.map(item => item.description) || [],
    emoji: memoryData.structured?.emoji || "💭"
  };

  // Get the messages collection
  const messagesCollection = await astraDb.collection("messages");
  
  // Create the message document
  const messageId = uuidv4();
  console.log('Creating message document with ID:', messageId);
  
  const messageDocument = {
    _id: messageId,
    userId,
    sessionId: userId,
    role: "user",
    content: fullTranscript,
    length: fullTranscript.length,
    createdAt: new Date(memoryData.created_at).toISOString(),
    type: "omi_memory", 
    pseudonym: hasSpeakerInfo ? "Conversation" : "Omi User",
    $vector: embedding,
    analysis: {
      title: analysis.title,
      overview: analysis.overview,
      category: analysis.category,
      actionItems: analysis.actionItems,
      emoji: analysis.emoji
    },
    metadata: {
      source: "omi",
      version: "2.0",
      hasEmbedding: !!embedding,
      linkedToUser: userId,
      formatVersion: "v2",
      hasSpeakers: hasSpeakerInfo,
      originalData: {
        id: memoryData.id,
        created_at: memoryData.created_at,
        started_at: memoryData.started_at,
        finished_at: memoryData.finished_at,
        photos: memoryData.photos || [],
        apps_response: memoryData.apps_response || [],
        discarded: memoryData.discarded || false
      }
    }
  };

  // Insert the message into the database
  console.log('Inserting message into database...');
  await messagesCollection.insertOne(messageDocument);
  console.log('Message inserted successfully with ID:', messageId);

  return NextResponse.json({ 
    success: true,
    message: 'Memory processed and stored successfully',
    messageId: messageId
  });
}

/**
 * Handles real-time transcript processing from Omi
 * @param uid The user ID from Omi
 * @param sessionId The session ID for this conversation
 * @param segments The transcript segments from Omi
 * @returns NextResponse with the result
 */
async function handleRealTimeTranscript(uid: string, sessionId: string, segments: any[]) {
  console.log('Processing real-time transcript request');
  console.log(`Received ${segments.length} transcript segments for session ${sessionId}`);
  
  // Validation
  if (!segments || !Array.isArray(segments) || segments.length === 0) {
    console.error('Invalid transcript data - empty or missing segments');
    return NextResponse.json({ 
      success: false, 
      message: 'Invalid transcript data: empty or missing segments'
    }, { status: 400 });
  }

  // Look up the user by omiUid
  console.log('Looking up user by Omi UID:', uid);
  const usersCollection = await astraDb.collection("usersandloobricates");
  const user = await usersCollection.findOne({ 
    dataType: "userAccount",
    omiUid: uid 
  });
  
  if (!user) {
    console.error('No user found for Omi UID:', uid);
    return NextResponse.json({ 
      success: false, 
      message: 'No Loob account linked with this Omi account' 
    }, { status: 404 });
  }

  const userId = user._id;
  console.log('Processing real-time transcript for user ID:', userId);

  // Process transcript segments
  const fullTranscript = segments
    .map((segment: any) => {
      if (segment.speaker) {
        return `${segment.speaker}: ${segment.text}`;
      }
      return segment.text;
    })
    .join("\n");

  // Generate a unique ID for this transcript chunk
  const chunkId = uuidv4();
  
  // Get the messages collection
  const messagesCollection = await astraDb.collection("messages");
  
  // Check if we already have messages for this session
  const existingChunks = await messagesCollection.find({
    userId: userId,
    "metadata.omiSessionId": sessionId,
    type: "omi_realtime_transcript"
  }).toArray();
  
  console.log(`Found ${existingChunks.length} existing chunks for this session`);
  
  // Create the message document for this chunk
  const messageDocument = {
    _id: chunkId,
    userId,
    sessionId,
    role: "user",
    content: fullTranscript,
    length: fullTranscript.length,
    createdAt: new Date().toISOString(),
    type: "omi_realtime_transcript",
    pseudonym: "Omi Live",
    metadata: {
      source: "omi",
      version: "2.0",
      linkedToUser: userId,
      formatVersion: "v2",
      omiSessionId: sessionId,
      chunkIndex: existingChunks.length,
      isLatestChunk: true,
      rawSegments: segments
    }
  };

  // Insert the message into the database
  console.log('Inserting transcript chunk into database...');
  await messagesCollection.insertOne(messageDocument);
  
  // Update previous chunks to mark them as not latest
  if (existingChunks.length > 0) {
    await messagesCollection.updateMany(
      {
        userId: userId,
        "metadata.omiSessionId": sessionId,
        type: "omi_realtime_transcript",
        _id: { $ne: chunkId }
      },
      {
        $set: {
          "metadata.isLatestChunk": false
        }
      }
    );
  }
  
  console.log('Transcript chunk processed successfully with ID:', chunkId);

  return NextResponse.json({ 
    success: true,
    message: 'Real-time transcript chunk processed successfully',
    chunkId: chunkId,
    chunkIndex: existingChunks.length
  });
}

// Handle OPTIONS request for CORS preflight
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
  });
}

// GET - Documentation endpoint for the webhook
export async function GET() {
  const baseUrl = 'https://www.loob.club';
  const webhookUrl = `${baseUrl}/api/omi-webhook`;
  
  return NextResponse.json({
    name: "Omi Webhook API",
    description: "Webhook endpoint for Omi device integration",
    webhookUrl: webhookUrl,
    usage: {
      memoryCreation: {
        method: "POST",
        url: `${webhookUrl}?uid=<your_omi_uid>`,
        contentType: "application/json",
        body: "Omi memory object format"
      },
      realTimeTranscript: {
        method: "POST",
        url: `${webhookUrl}?session_id=<session_id>&uid=<your_omi_uid>`,
        contentType: "application/json",
        body: "Array of transcript segments"
      }
    },
    setup: {
      description: "Webhook URL for Omi Integration",
      instructions: [
        "1. First, link your Omi account to your Loob account using the Omi Account Link feature",
        "2. Use the following URL in the Omi app settings:",
        `${webhookUrl}`,
        "3. The uid parameter will be automatically added by the Omi app",
        "4. For memory creation, set the URL as Memory Creation Webhook",
        "5. For real-time transcripts, set the URL as Real-Time Transcript Webhook"
      ]
    },
    status: "Active and ready to receive Omi data"
  });
} 