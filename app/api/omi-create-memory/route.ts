import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '@/lib/astradb';

/**
 * Creates a memory in the Omi app
 * This endpoint creates a memory in the user's Omi account based on the
 * 'Create Memories' Import specification from the Omi API
 */
export async function POST(request: NextRequest) {
  try {
    const { userId, content, tags, source } = await request.json();
    
    if (!userId || !content) {
      return NextResponse.json({ 
        success: false, 
        error: 'User ID and memory content are required' 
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

    // Get Omi API key from environment with detailed logging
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

    // Create payload for Omi API based on documentation requirements
    const payload = {
      // Required - The text from which memories will be extracted
      text: content,
      
      // Explicitly defined memories array
      memories: [
        {
          content: content,
          tags: tags || []
        }
      ],
      
      // Source metadata
      text_source: source || "other",
      text_source_spec: "loob_memory"
    };
    
    // Send to Omi API
    console.log('Sending memory to Omi API:', JSON.stringify(payload));
    
    // Format matches the example from provided Flask sample code
    const apiUrl = `https://api.omi.me/v2/integrations/${appId}/user/memories?uid=${user.omiUid}`;
    console.log(`Using API URL: ${apiUrl}`);
    
    const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${omiApiKey}`
        },
        body: JSON.stringify(payload)
      }
    );

    // Check the response
    if (!response.ok) {
      let errorDetails;
      try {
        errorDetails = await response.json();
      } catch (e) {
        errorDetails = await response.text();
      }
      
      console.error(`Failed to create memory in Omi: ${response.status} ${response.statusText}`);
      console.error(`Response body:`, errorDetails);
      
      // Additional debug info for 403 errors
      if (response.status === 403) {
        console.error('403 Forbidden error details:');
        console.error('1. Check if API key is valid and not expired');
        console.error('2. Verify app_id is correctly registered with Omi');
        console.error('3. Confirm app has create_memories capability');
        console.error('4. Ensure user has authorized this app in their Omi account');
        console.error(`5. API URL used: ${apiUrl}`);
      }
      
      return NextResponse.json({ 
        success: false, 
        error: `Failed to create memory in Omi: ${response.status} ${response.statusText}`,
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
    
    console.log(`Successfully created memory in Omi for user ${userId}. Response:`, responseData);

    // Also store this memory in our local database for consistency
    try {
      const messagesCollection = await astraDb.collection("messages");
      const messageDocument = {
        _id: `omi-memory-${Date.now()}`,
        userId,
        sessionId: userId,
        role: "user", 
        content: content,
        length: content.length,
        createdAt: new Date().toISOString(),
        type: "omi_memory",
        pseudonym: user.pseudonym || "User",
        metadata: {
          source: "loob",
          version: "1.0",
          hasEmbedding: false,
          linkedToUser: user.omiUid,
          formatVersion: "v2",
          tags: tags || []
        }
      };
      
      await messagesCollection.insertOne(messageDocument);
      console.log(`Also stored memory in local DB for user ${userId}`);
    } catch (dbError) {
      console.error('Error storing memory in local DB:', dbError);
      // Continue even if local storage fails
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Memory created successfully in Omi'
    });
  } catch (error) {
    console.error('Error creating memory in Omi:', error);
    return NextResponse.json({ 
      success: false, 
      error: 'An unexpected error occurred'
    }, { status: 500 });
  }
}

// GET - Documentation endpoint for the API
export async function GET() {
  return NextResponse.json({
    name: "Omi Create Memory API",
    description: "API endpoint for creating memories in user's Omi accounts",
    usage: {
      method: "POST",
      url: "/api/omi-create-memory",
      contentType: "application/json",
      body: {
        userId: "Required. The Loob user ID",
        content: "Required. The content of the memory",
        tags: "Optional. Array of tags to associate with the memory",
        source: "Optional. Source of the memory (options: 'email', 'social_post', 'other')"
      }
    },
    example: {
      request: {
        userId: "123456",
        content: "User prefers vegetarian food options",
        tags: ["preferences", "food"],
        source: "other"
      },
      response: {
        success: true,
        message: "Memory created successfully in Omi"
      }
    }
  });
} 