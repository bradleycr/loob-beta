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
    
    console.log('Omi setup check for UID:', omiUid);
    
    if (!omiUid) {
      // If no UID provided, return setup not completed
      console.log('No UID provided in setup check');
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

    const isSetupCompleted = !!user;
    console.log('User found for UID?', isSetupCompleted);

    // Return setup completion status in the format Omi expects
    return NextResponse.json(
      { is_setup_completed: isSetupCompleted },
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
    
    console.log('Omi setup check POST for UID:', omiUid);
    
    if (!omiUid) {
      return NextResponse.json({ 
        success: false, 
        error: 'Omi UID is required' 
      }, { status: 400 });
    }

    // Get the user's document
    const usersCollection = await astraDb.collection("usersandloobricates");
    const user = await usersCollection.findOne({ 
      omiUid: omiUid,
      dataType: 'userAccount'
    });

    const isSetupCompleted = !!user;
    console.log('User found for UID in POST?', isSetupCompleted);

    // Return the setup completion status in the format Omi expects
    return NextResponse.json({
      is_setup_completed: isSetupCompleted
    });
  } catch (error) {
    console.error('Error checking Omi setup status:', error);
    return NextResponse.json(
      { 
        is_setup_completed: false
      },
      { status: 200 }
    );
  }
} 