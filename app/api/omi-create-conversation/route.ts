import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '@/lib/astradb';
import { getOmiApiKey, omiUserUrl, omiAuthHeaders, readOmiErrorDetails } from '@/lib/omi';

/**
 * Creates a conversation in the Omi app
 * This endpoint creates a conversation in the user's Omi account based on the
 * 'Create Conversation' Import specification from the Omi API
 */
export async function POST(request: NextRequest) {
  try {
    const { userId, content, title, source } = await request.json();
    
    if (!userId || !content) {
      return NextResponse.json({ 
        success: false, 
        error: 'User ID and conversation content are required' 
      }, { status: 400 });
    }

    // Get the user's Omi UID
    const usersCollection = await astraDb.collection("usersandloobricates");
    const user = await usersCollection.findOne({ 
      _id: userId,
      dataType: 'userAccount'
    });

    if (!user) {
      return NextResponse.json({ 
        success: false, 
        error: 'User not found' 
      }, { status: 404 });
    }

    if (!user.omiUid) {
      return NextResponse.json({ 
        success: false, 
        error: 'User does not have a linked Omi account' 
      }, { status: 400 });
    }

    const omiApiKey = getOmiApiKey();
    if (!omiApiKey) {
      console.error('OMI_API_KEY is not configured');
      return NextResponse.json(
        { success: false, error: 'Omi integration is not configured on the server' },
        { status: 500 },
      );
    }

    // Current timestamp for started_at and finished_at
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

    // Create payload for Omi API based on the documentation
    const payload = {
      text: content,
      started_at: fiveMinutesAgo.toISOString(),
      finished_at: now.toISOString(),
      text_source: source || "message",
      text_source_spec: "loob_conversation",
      language: "en"
    };
    
    const apiUrl = omiUserUrl('conversations', user.omiUid);
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: omiAuthHeaders(omiApiKey),
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorDetails = await readOmiErrorDetails(response);
      console.error(`Failed to create conversation in Omi: ${response.status} ${response.statusText}`, errorDetails);

      const statusMessage =
        response.status === 403
          ? 'Omi rejected the request (403). Make sure your Omi account has authorised Loob.'
          : response.status === 404
            ? 'Omi could not find this integration or user.'
            : `Failed to create conversation in Omi: ${response.status} ${response.statusText}`;

      return NextResponse.json(
        { success: false, error: statusMessage, details: errorDetails },
        { status: 502 },
      );
    }

    // Get the successful response data
    let responseData;
    try {
      responseData = await response.json();
    } catch (e) {
      responseData = {};
    }
    
    console.log(`Successfully created conversation in Omi for user ${userId}. Response:`, responseData);

    // Also store this conversation in our local database for consistency
    try {
      const messagesCollection = await astraDb.collection("messages");
      const messageDocument = {
        _id: `omi-conversation-${Date.now()}`,
        userId,
        sessionId: userId,
        role: "user", 
        content: content,
        length: content.length,
        createdAt: new Date().toISOString(),
        type: "omi_conversation",
        pseudonym: user.pseudonym || "User",
        metadata: {
          source: "loob",
          version: "1.0",
          hasEmbedding: false,
          linkedToUser: user.omiUid,
          formatVersion: "v2",
          title: title || "Conversation from Loob"
        }
      };
      
      await messagesCollection.insertOne(messageDocument);
      console.log(`Also stored conversation in local DB for user ${userId}`);
    } catch (dbError) {
      console.error('Error storing conversation in local DB:', dbError);
      // Continue even if local storage fails
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Conversation created successfully in Omi'
    });
  } catch (error) {
    console.error('Error creating conversation in Omi:', error);
    return NextResponse.json({ 
      success: false, 
      error: 'An unexpected error occurred'
    }, { status: 500 });
  }
}

// GET - Documentation endpoint for the API
export async function GET() {
  return NextResponse.json({
    name: "Omi Create Conversation API",
    description: "API endpoint for creating conversations in user's Omi accounts",
    usage: {
      method: "POST",
      url: "/api/omi-create-conversation",
      contentType: "application/json",
      body: {
        userId: "Required. The Loob user ID",
        content: "Required. The content of the conversation",
        title: "Optional. Title for the conversation",
        source: "Optional. Source of the conversation (options: 'audio_transcript', 'message', 'other_text')"
      }
    },
    example: {
      request: {
        userId: "123456",
        content: "This is a long conversation that will be processed by Omi...",
        title: "Meeting notes",
        source: "message"
      },
      response: {
        success: true,
        message: "Conversation created successfully in Omi"
      }
    }
  });
} 