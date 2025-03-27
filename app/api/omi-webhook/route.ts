import { NextResponse } from 'next/server';
import { astraDb } from '@/lib/astraDB';
import OpenAI from "openai";
import { v4 as uuidv4 } from "uuid";

// Initialize OpenAI
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * Webhook endpoint for Omi memory creation
 * This endpoint receives memory objects from Omi devices and stores them
 * in the database after processing.
 */
export async function POST(req: Request) {
  try {
    // Parse the JSON body first
    const memoryData = await req.json();
    
    // Basic validation for the new Omi format
    if (!memoryData || !memoryData.created_at) {
      return NextResponse.json({ 
        success: false, 
        message: 'Invalid memory data: missing required fields'
      }, { status: 400 });
    }

    // Get Omi device ID from the memory payload
    const omiDeviceId = memoryData.device_id || memoryData.deviceId;
    
    if (!omiDeviceId) {
      return NextResponse.json({ 
        success: false, 
        message: 'Omi device ID is required in the memory payload' 
      }, { status: 400 });
    }

    // Look up the associated Loob user ID from the usersandloobricates collection
    const usersCollection = await astraDb.collection("usersandloobricates");
    const user = await usersCollection.findOne({ 
      "dataType": "userAccount",
      "omiDevices": { $contains: omiDeviceId }
    });

    if (!user) {
      return NextResponse.json({ 
        success: false, 
        message: 'No Loob account found for this Omi device' 
      }, { status: 404 });
    }

    const userId = user._id;

    // Check for transcript segments and combine them into a single text
    let fullTranscript = "";
    let hasSpeakerInfo = false;
    
    if (memoryData.transcript_segments && Array.isArray(memoryData.transcript_segments) && memoryData.transcript_segments.length > 0) {
      // Format the transcript with speaker information if available
      const formattedSegments = memoryData.transcript_segments.map((segment: any) => {
        if (segment.speaker && segment.text) {
          hasSpeakerInfo = true;
          const speakerLabel = segment.is_user ? "You" : `Speaker ${segment.speakerId || segment.speaker.replace('SPEAKER_', '')}`;
          return `${speakerLabel}: ${segment.text}`;
        }
        return segment.text || "";
      });
      
      fullTranscript = formattedSegments.join("\n\n");
    }
    
    // If no transcript, check if there's structured data we can use
    if (!fullTranscript && memoryData.structured) {
      const structuredParts = [];
      
      if (memoryData.structured.title) {
        structuredParts.push(`Title: ${memoryData.structured.title}`);
      }
      
      if (memoryData.structured.overview) {
        structuredParts.push(`Overview: ${memoryData.structured.overview}`);
      }
      
      if (memoryData.structured.action_items && memoryData.structured.action_items.length > 0) {
        structuredParts.push("Action Items:");
        memoryData.structured.action_items.forEach((item: any, index: number) => {
          structuredParts.push(`  ${index + 1}. ${item.description}`);
        });
      }
      
      fullTranscript = structuredParts.join("\n\n");
    }

    if (!fullTranscript) {
      return NextResponse.json({ 
        success: false, 
        error: 'No transcript or structured content found in memory data'
      }, { status: 400 });
    }

    // For test user ID, we still log
    if (userId === 'test-user-id') {
      console.log(`TEST MODE: Received Omi webhook data for test-user-id`);
      console.log('Memory content:', fullTranscript.substring(0, 100) + '...');
    }

    // Generate embedding for semantic search
    console.log("Generating embedding for Omi memory...");
    const embeddingResponse = await openai.embeddings.create({
      model: "text-embedding-ada-002",
      input: fullTranscript,
    });

    // Initialize analysis object 
    // Use structured data if available, otherwise use OpenAI for analysis
    let analysis = {
      title: memoryData.structured?.title || "Omi Memory",
      topics: [],
      mood: null,
      actionItems: []
    };
    
    // If we have structured data with action items, use those instead of generating them
    if (memoryData.structured?.action_items && memoryData.structured.action_items.length > 0) {
      analysis.actionItems = memoryData.structured.action_items.map((item: any) => item.description);
    }
    
    // If we don't have a title or need to extract topics, use OpenAI analysis
    if (!memoryData.structured?.title || !memoryData.structured?.category) {
      console.log("Analyzing Omi memory content...");
      const analysisCompletion = await openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [
          {
            role: "system",
            content: `You are an AI that analyzes text and extracts key information.
            Extract the following from the text:
            1. A short title that summarizes the content
            2. A list of topics mentioned
            3. The overall mood or sentiment
            4. Any action items or tasks mentioned that aren't already in this list: ${analysis.actionItems.join(", ")}
            
            Format your response as JSON with the following structure:
            {
              "title": "Short title",
              "topics": ["topic1", "topic2"],
              "mood": "overall mood",
              "actionItems": ["action item 1", "action item 2"]
            }`
          },
          {
            role: "user",
            content: fullTranscript
          }
        ],
        temperature: 0.5,
      });

      // Extract and parse the JSON from the completion
      const analysisText = analysisCompletion.choices[0].message.content || '{}';
      try {
        // Try to parse the JSON response
        const jsonMatch = analysisText.match(/({[\s\S]*})/);
        if (jsonMatch) {
          const aiAnalysis = JSON.parse(jsonMatch[0]);
          
          // Only override the title if we don't have one from structured data
          if (!analysis.title || analysis.title === "Omi Memory") {
            analysis.title = aiAnalysis.title;
          }
          
          analysis.topics = aiAnalysis.topics || [];
          analysis.mood = aiAnalysis.mood || null;
          
          // Combine AI-generated action items with structured ones
          if (aiAnalysis.actionItems && aiAnalysis.actionItems.length > 0) {
            // Filter out duplicates
            const newActionItems = aiAnalysis.actionItems.filter(
              (item: string) => !analysis.actionItems.includes(item)
            );
            analysis.actionItems = [...analysis.actionItems, ...newActionItems];
          }
        }
      } catch (error) {
        console.error("Error parsing analysis JSON:", error);
        // We already have fallback values in the analysis object
      }
    } else if (memoryData.structured?.category) {
      // If we have a category, add it as a topic
      analysis.topics = [memoryData.structured.category];
    }

    // Create memory document for storage
    const messagesCollection = await astraDb.collection("messages");
    
    // Check for duplicate content based on content and userId
    const existingMemory = await messagesCollection.findOne({ 
      userId,
      content: fullTranscript,
      type: "omi_memory"
    });

    if (existingMemory) {
      console.log("Duplicate Omi memory detected. Skipping save.");
      return NextResponse.json({ 
        success: true,
        messageId: existingMemory._id,
        duplicate: true
      });
    }
    
    // Extract emoji if available
    const displayEmoji = memoryData.structured?.emoji || null;
    
    const messageDocument = {
      _id: uuidv4(),
      userId, // Use the associated Loob user ID
      sessionId: userId,
      role: "user",
      content: fullTranscript,
      length: fullTranscript.length,
      createdAt: new Date(memoryData.created_at).toISOString(),
      type: "omi_memory", 
      pseudonym: hasSpeakerInfo ? "Conversation" : "Omi User",
      $vector: embeddingResponse.data[0].embedding,
      analysis: {
        title: analysis.title || "Omi Memory",
        mood: analysis.mood || null,
        topics: analysis.topics || [],
        actionItems: analysis.actionItems || [],
        sentiment: null,
        emoji: displayEmoji
      },
      metadata: {
        source: "omi",
        version: "1.0",
        hasEmbedding: true,
        linkedToUser: userId,
        formatVersion: "v2",
        hasSpeakers: hasSpeakerInfo,
        omiDeviceId, // Store the Omi device ID
        originalData: {
          id: memoryData.id,
          created_at: memoryData.created_at,
          started_at: memoryData.started_at,
          finished_at: memoryData.finished_at,
          structured: memoryData.structured || {},
          apps_response: memoryData.apps_response || [],
          discarded: memoryData.discarded || false
        }
      }
    };

    // Save to database
    await messagesCollection.insertOne(messageDocument);
    console.log(`Saved universal Omi memory to DB (userId: ${userId})`);
    
    return NextResponse.json({ 
      success: true,
      messageId: messageDocument._id 
    });
  } catch (error) {
    console.error('Error processing Omi webhook:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Failed to process webhook data' 
      },
      { status: 500 }
    );
  }
}

// GET - Documentation endpoint for the webhook
export async function GET() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.loob.life';
  const webhookUrl = `${baseUrl}/api/omi-webhook`;
  
  return NextResponse.json({
    name: "Omi Webhook API",
    description: "Webhook endpoint for Omi device memory integration",
    webhookUrl: webhookUrl,
    usage: {
      method: "POST",
      url: webhookUrl,
      body: "Omi memory object with device_id field",
      contentType: "application/json"
    },
    setup: {
      description: "Webhook URL for Omi Integration",
      instructions: [
        "1. First, link your Omi account to your Loob account using the Omi Account Link feature",
        "2. Use the following URL in the Omi app settings:",
        webhookUrl,
        "3. Include your device_id in each memory payload",
        "4. All memories will be stored and accessible in your Memory Bank"
      ]
    },
    testing: {
      status: "Active",
      note: "During testing, use 'test-device-id' as the device_id in the payload"
    },
    exampleRequest: {
      url: webhookUrl,
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: {
        "device_id": "example-device-id",
        "id": "example-memory-id",
        "created_at": "2023-04-01T12:00:00Z",
        "started_at": "2023-04-01T11:55:00Z",
        "finished_at": "2023-04-01T12:00:00Z",
        "transcript_segments": [
          { "text": "This is an example memory from Omi." }
        ]
      }
    },
    documentation: "For more detailed integration documentation, visit the Loob documentation."
  });
} 