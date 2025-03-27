import { NextResponse } from 'next/server';
import { astraDb } from '@/lib/astraDB';
import OpenAI from "openai";
import { v4 as uuidv4 } from "uuid";

// Initialize OpenAI
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * Webhook endpoint for Omi memory creation
 * This endpoint receives memory objects from Omi and stores them
 * in the database after processing.
 */
export async function POST(req: Request) {
  try {
    console.log('Received webhook request from Omi');
    
    // Get the uid from the query parameters
    const { searchParams } = new URL(req.url);
    const uid = searchParams.get('uid');
    console.log('UID from query params:', uid);
    
    if (!uid) {
      console.error('Missing uid in query parameters');
      return NextResponse.json({ 
        success: false, 
        message: 'uid is required in query parameters'
      }, { status: 400 });
    }

    // Parse the JSON body first
    const memoryData = await req.json();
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

  } catch (error) {
    console.error('Error processing webhook:', error);
    return NextResponse.json({ 
      success: false, 
      message: 'Internal server error processing memory',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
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
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.loob.club';
  const webhookUrl = `${baseUrl}/api/omi-webhook`;
  
  return NextResponse.json({
    name: "Omi Webhook API",
    description: "Webhook endpoint for Omi device memory integration",
    webhookUrl: webhookUrl,
    usage: {
      method: "POST",
      url: `${webhookUrl}?uid=<your_omi_uid>`,
      contentType: "application/json",
      body: "Omi memory object format"
    },
    setup: {
      description: "Webhook URL for Omi Integration",
      instructions: [
        "1. First, link your Omi account to your Loob account using the Omi Account Link feature",
        "2. Use the following URL in the Omi app settings:",
        `${webhookUrl}`,
        "3. The uid parameter will be automatically added by the Omi app",
        "4. All memories will be stored and accessible in your Memory Bank"
      ]
    },
    status: "Active and ready to receive Omi memories"
  });
} 