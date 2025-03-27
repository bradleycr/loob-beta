import { NextRequest, NextResponse } from 'next/server';
import { astraDb } from '../../../lib/astraDB';

/**
 * This endpoint signals to the Omi app that the setup process is complete.
 * It returns a simple JSON response with setup completion status as required by Omi API.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const omiUid = searchParams.get('uid');
    
    if (!omiUid) {
      // If no UID provided, return setup not completed
      return NextResponse.json(
        { is_setup_completed: false },
        { 
          status: 200,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          } 
        }
      );
    }

    // Get the user's document
    const usersCollection = await astraDb.collection("usersandloobricates");
    
    // Check if any user has this omiUid
    const user = await usersCollection.findOne({ 
      omiUid: omiUid,
      dataType: 'userAccount'
    });

    // Return setup completion status in the format Omi expects
    return NextResponse.json(
      { is_setup_completed: !!user },
      { 
        status: 200,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        } 
      }
    );
  } catch (error) {
    console.error('Error checking Omi setup status:', error);
    // Even on error, return a valid response to Omi
    return NextResponse.json(
      { is_setup_completed: false },
      { 
        status: 200,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        } 
      }
    );
  }
}

// Handle OPTIONS request for CORS preflight
export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
  });
}

export async function POST(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const omiUid = searchParams.get('uid');
    
    if (!omiUid) {
      return NextResponse.json({ 
        success: false, 
        error: 'Omi UID is required' 
      }, { status: 400 });
    }

    // Get the user's document
    const usersCollection = await astraDb.collection("usersandloobricates");
    const user = await usersCollection.findOne({ 
      "dataType": "userAccount",
      "omiDevices": { $contains: omiUid }
    });

    if (!user) {
      return NextResponse.json({ 
        success: false, 
        error: 'User not found' 
      }, { status: 404 });
    }

    // Check if the user has linked their Omi account
    const hasOmiDevice = user.omiDevices?.includes(omiUid);

    // Return the setup completion status
    return NextResponse.json({
      is_setup_completed: hasOmiDevice || false,
      message: hasOmiDevice ? 'Omi account successfully linked' : 'Omi account not yet linked'
    });
  } catch (error) {
    console.error('Error checking Omi setup status:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Failed to check setup status' 
      },
      { status: 500 }
    );
  }
} 