import { NextResponse } from 'next/server';
import { astraDb } from '@/lib/astraDB';

/**
 * Link Omi account to Loob account
 */
export async function POST(req: Request) {
  try {
    const { userId, omiUid } = await req.json();
    
    if (!userId || !omiUid) {
      return NextResponse.json({ 
        success: false, 
        message: 'User ID and Omi UID are required' 
      }, { status: 400 });
    }

    // Verify user exists
    const usersCollection = await astraDb.collection("usersandloobricates");
    const user = await usersCollection.findOne({ 
      _id: userId, 
      dataType: 'userAccount' 
    });

    if (!user) {
      return NextResponse.json({ 
        success: false, 
        message: 'User not found' 
      }, { status: 404 });
    }

    // Add the Omi UID to the user's document
    const omiDevices = user.omiDevices || [];
    if (!omiDevices.includes(omiUid)) {
      omiDevices.push(omiUid);
      await usersCollection.updateOne(
        { _id: userId },
        { $set: { omiDevices } }
      );
    }

    // Return success
    return NextResponse.json({
      success: true,
      message: 'Account successfully linked'
    });
  } catch (error) {
    console.error('Error linking Omi account:', error);
    return NextResponse.json(
      { 
        success: false,
        message: 'Failed to link account' 
      },
      { status: 500 }
    );
  }
}

/**
 * Handle direct Omi auth link
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const omiUid = searchParams.get('uid');
    
    if (!omiUid) {
      return NextResponse.json({ 
        success: false, 
        error: 'Omi UID is required' 
      }, { status: 400 });
    }

    // Return HTML that will redirect to our browser link page
    return new NextResponse(
      `<!DOCTYPE html>
      <html>
        <head>
          <meta http-equiv="refresh" content="0;url=/omi-browser-link?uid=${omiUid}">
        </head>
        <body>
          <p>Redirecting to Loob account linking...</p>
        </body>
      </html>`,
      {
        headers: {
          'Content-Type': 'text/html',
        },
      }
    );
  } catch (error) {
    console.error('Error handling Omi auth:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Failed to handle Omi auth' 
      },
      { status: 500 }
    );
  }
} 