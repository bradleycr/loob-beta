import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '@/lib/astraDB';

/**
 * Sends an update to the Omi app as a notification
 * This endpoint creates a conversation in the Omi app that can 
 * trigger a notification for the user
 */
export async function POST(request: NextRequest) {
  try {
    const { userId, title, message, scheduledTime } = await request.json();
    
    if (!userId || !message) {
      return NextResponse.json({ 
        success: false, 
        error: 'User ID and message are required' 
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
    const omiApiKey = process.env.OMI_API_KEY;
    if (!omiApiKey) {
      console.error('Omi API key is not configured');
      return NextResponse.json({ 
        success: false, 
        error: 'Omi integration is not configured properly' 
      }, { status: 500 });
    }

    // Create payload for Omi API
    const now = new Date();
    const startTime = scheduledTime ? new Date(scheduledTime) : now;
    
    const payload = {
      started_at: startTime.toISOString(),
      finished_at: new Date(startTime.getTime() + 60000).toISOString(), // 1 minute later
      text: message,
      text_source: "other_text",
      text_source_spec: "loob_update",
      language: "en",
      structured: {
        title: title || "Update from Loob",
        overview: message,
        emoji: "📢",
        category: "notification",
        action_items: [
          {
            description: "Check Loob for updates",
            completed: false
          }
        ]
      }
    };

    // The Omi app ID - this would need to be replaced with your actual app ID
    const appId = process.env.OMI_APP_ID || "loob_app";
    
    // Send to Omi API
    const response = await fetch(
      `https://api.omi.me/v2/integrations/${appId}/user/conversations?uid=${user.omiUid}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${omiApiKey}`
        },
        body: JSON.stringify(payload)
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('Failed to send update to Omi:', errorData);
      return NextResponse.json({ 
        success: false, 
        error: 'Failed to send update to Omi' 
      }, { status: 500 });
    }

    // Log the successful update
    console.log(`Successfully sent update to Omi for user ${userId}`);

    return NextResponse.json({ 
      success: true, 
      message: 'Update sent successfully'
    });
  } catch (error) {
    console.error('Error sending update to Omi:', error);
    return NextResponse.json({ 
      success: false, 
      error: 'An unexpected error occurred'
    }, { status: 500 });
  }
}

// GET - Documentation endpoint for the API
export async function GET() {
  return NextResponse.json({
    name: "Omi Send Update API",
    description: "API endpoint for sending updates to users' Omi devices",
    usage: {
      method: "POST",
      url: "/api/omi-send-update",
      contentType: "application/json",
      body: {
        userId: "Required. The Loob user ID",
        title: "Optional. The title of the update",
        message: "Required. The content of the update",
        scheduledTime: "Optional. ISO date string for when to schedule the notification"
      }
    },
    example: {
      request: {
        userId: "123456",
        title: "Reminder",
        message: "Don't forget about your event today!",
        scheduledTime: "2024-07-21T15:00:00Z"
      },
      response: {
        success: true,
        message: "Update sent successfully"
      }
    }
  });
} 