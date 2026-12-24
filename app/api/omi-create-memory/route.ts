import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '@/lib/astradb';
import { getOmiApiKey, omiUserUrl, omiAuthHeaders, readOmiErrorDetails } from '@/lib/omi';
import { authenticateMemoryRequest, canAccessMemoryUser } from '@/lib/memoryAuth';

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

    const auth = await authenticateMemoryRequest(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    if (!canAccessMemoryUser(auth, String(userId))) {
      return NextResponse.json(
        { success: false, error: 'You can only add memories for your own account' },
        { status: 403 }
      );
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
    
    const apiUrl = omiUserUrl('memories', user.omiUid);
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: omiAuthHeaders(omiApiKey),
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorDetails = await readOmiErrorDetails(response);
      console.error(`Failed to create memory in Omi: ${response.status} ${response.statusText}`, errorDetails);

      const statusMessage =
        response.status === 403
          ? 'Omi rejected the request (403). Make sure your Omi account has authorised Loob.'
          : response.status === 404
            ? 'Omi could not find this integration or user.'
            : `Failed to create memory in Omi: ${response.status} ${response.statusText}`;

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