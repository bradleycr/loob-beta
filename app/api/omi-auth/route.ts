import { NextRequest, NextResponse } from 'next/server';
import { connectAstraDb } from '@/lib/astraDB';
import { redirect } from 'next/navigation';

// Helper function to safely get base URL
function getBaseUrl(request: NextRequest): string {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) return appUrl;
  
  // Fallback to request origin
  const origin = request.headers.get('origin') || request.nextUrl.origin;
  return origin;
}

/**
 * Link Omi account to Loob account
 */
export async function POST(request: NextRequest) {
  try {
    const { userId, omiUid } = await request.json();
    
    if (!userId || !omiUid) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Connect to AstraDB
    const { db, usersCollection } = await connectAstraDb();
    
    // Update user document
    const result = await usersCollection.updateOne(
      { id: userId },
      { $set: { omiUid } }
    );

    if (!result || result.matchedCount === 0) {
      return NextResponse.json(
        { success: false, error: 'User not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to link Omi account:', error);
    
    return NextResponse.json(
      { success: false, error: 'Failed to link account' },
      { status: 500 }
    );
  }
}

/**
 * Handle direct Omi auth link
 */
export async function GET(request: NextRequest) {
  try {
    // Extract UID from URL
    const omiUid = request.nextUrl.searchParams.get('uid');
    
    if (!omiUid) {
      return NextResponse.json(
        { success: false, error: 'No Omi UID provided' },
        { status: 400 }
      );
    }
    
    // Construct redirect URL to browser link page
    const baseUrl = getBaseUrl(request);
    const redirectUrl = `${baseUrl}/omi-browser-link?uid=${omiUid}`;
    
    // Create an HTML response that will redirect browser
    return new NextResponse(
      `<!DOCTYPE html>
      <html>
        <head>
          <meta http-equiv="refresh" content="0;url=${redirectUrl}">
          <title>Redirecting to Loob...</title>
          <style>
            body {
              font-family: system-ui, -apple-system, sans-serif;
              background: #111;
              color: white;
              display: flex;
              align-items: center;
              justify-content: center;
              height: 100vh;
              margin: 0;
            }
            .container {
              text-align: center;
              padding: 2rem;
            }
            .loader {
              margin: 2rem auto;
              border: 3px solid rgba(255,255,255,0.2);
              border-radius: 50%;
              border-top: 3px solid white;
              width: 30px;
              height: 30px;
              animation: spin 1s linear infinite;
            }
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
          </style>
        </head>
        <body>
          <div class="container">
            <h2>Redirecting to Loob...</h2>
            <div class="loader"></div>
            <p>If you are not redirected automatically, <a href="${redirectUrl}" style="color: #38bdf8;">click here</a>.</p>
          </div>
          <script>
            window.location.href = "${redirectUrl}";
          </script>
        </body>
      </html>`,
      {
        headers: {
          'Content-Type': 'text/html',
        },
      }
    );
  } catch (error) {
    console.error('Error in Omi auth GET endpoint:', error);
    return NextResponse.json(
      { success: false, error: 'Server error' },
      { status: 500 }
    );
  }
} 