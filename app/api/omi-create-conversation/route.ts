import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '@/lib/astradb';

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

    // Get Omi API key from environment
    const envApiKey = process.env.OMI_API_KEY;
    console.log(`Environment OMI_API_KEY value exists: ${!!envApiKey}`);
    
    // Fallback to the known API key from .env.local
    const omiApiKey = envApiKey || "sk_d19f8636e625905e44dd723ca1de5573"; // Value from .env.local
    
    // Get app ID from environment or use the value provided by user
    const appId = "01JQCQ7JKCCQN27WXR2SHVCQQR"; // Correct app ID
    
    // Log auth details (safely)
    console.log(`Using Omi API key: ${omiApiKey.substring(0, 5)}...${omiApiKey.substring(omiApiKey.length - 4)}`);
    console.log(`Using Omi App ID: ${appId}`);
    console.log(`User Omi UID: ${user.omiUid}`);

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
    
    // Send to Omi API
    const apiUrl = `https://api.omi.me/v2/integrations/${appId}/user/conversations?uid=${user.omiUid}`;
    console.log('Sending conversation to Omi API:', JSON.stringify(payload));
    console.log(`Using API URL: ${apiUrl}`);
    
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${omiApiKey}`
      },
      body: JSON.stringify(payload)
    });

    // Check the response
    if (!response.ok) {
      let errorDetails;
      try {
        errorDetails = await response.json();
      } catch (e) {
        errorDetails = await response.text();
      }
      
      console.error(`Failed to create conversation in Omi: ${response.status} ${response.statusText}`);
      console.error(`Response body:`, errorDetails);
      
      // Additional debug info for 403 errors
      if (response.status === 403) {
        console.error('403 Forbidden error details:');
        console.error('1. Check if API key is valid and not expired');
        console.error('2. Verify app_id is correctly registered with Omi');
        console.error('3. Confirm app has create_conversation capability');
        console.error('4. Ensure user has authorized this app in their Omi account');
        console.error(`5. API URL used: ${apiUrl}`);
      }
      
      return NextResponse.json({ 
        success: false, 
        error: `Failed to create conversation in Omi: ${response.status} ${response.statusText}`,
        details: errorDetails
      }, { status: 500 });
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