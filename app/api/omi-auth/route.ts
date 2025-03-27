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
 * Link Omi account to Loob account (will be deprecated)
 * This route now supports the new email verification flow but maintains
 * backward compatibility with the direct linking method
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, omiUid } = body;
    
    // Required field check
    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // If omiUid is provided, do direct linking (legacy flow)
    if (omiUid) {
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
    } 
    
    // In the future, we might add more logic here if needed
    
    return NextResponse.json(
      { success: false, error: 'Invalid request parameters' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Failed to process Omi account operation:', error);
    
    return NextResponse.json(
      { success: false, error: 'Failed to process request' },
      { status: 500 }
    );
  }
}

/**
 * Handle direct Omi auth link
 * This redirects users with a UID to the new browser link page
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
    // We'll now use loob.club instead of the dynamic base
    const redirectUrl = `https://loob.club/omi-browser-link?uid=${omiUid}`;
    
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
            .header {
              font-size: 1.75rem;
              font-weight: 700;
              margin-bottom: 0.5rem;
              background: linear-gradient(to right, #f9a8d4, #fd7e14);
              -webkit-background-clip: text;
              background-clip: text;
              color: transparent;
            }
            .loader {
              margin: 2rem auto;
              border: 3px solid rgba(255,255,255,0.2);
              border-radius: 50%;
              border-top: 3px solid #f9a8d4;
              width: 30px;
              height: 30px;
              animation: spin 1s linear infinite;
            }
            .link {
              color: #f9a8d4;
              text-decoration: none;
              transition: color 0.2s;
            }
            .link:hover {
              color: #fd7e14;
              text-decoration: underline;
            }
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
          </style>
        </head>
        <body>
          <div class="container">
            <h2 class="header">Redirecting to Loob</h2>
            <div class="loader"></div>
            <p>If you are not redirected automatically, <a href="${redirectUrl}" class="link">click here</a>.</p>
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