import { NextResponse } from 'next/server';
import { astraDb } from '@/lib/astraDB';
import { v4 as uuidv4 } from 'uuid';

// In-memory storage for active link codes
// In a production environment, this should be moved to Redis or another persistent store
type LinkCode = {
  code: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
};

const activeLinkCodes = new Map<string, LinkCode>();

// Clean up expired codes every minute
setInterval(() => {
  const now = new Date();
  for (const [code, data] of activeLinkCodes.entries()) {
    if (data.expiresAt < now) {
      activeLinkCodes.delete(code);
    }
  }
}, 60 * 1000);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId } = body;
    
    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'User ID is required' },
        { status: 400 }
      );
    }
    
    // Special case for testing
    if (userId === 'test-user-id' && process.env.NODE_ENV === 'development') {
      const code = 'TEST123';
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000); // 10 minutes from now
      
      // Store the code in memory
      activeLinkCodes.set(code, {
        code,
        userId,
        createdAt: now,
        expiresAt,
      });
      
      return NextResponse.json({
        success: true,
        code,
        expiresAt: expiresAt.toISOString(),
        userId,
      });
    }
    
    // Verify the user exists
    const usersCollection = await astraDb.collection('usersandloobricates');
    const user = await usersCollection.findOne({ _id: userId });
    
    if (!user) {
      return NextResponse.json(
        { success: false, message: 'User not found' },
        { status: 404 }
      );
    }
    
    // Generate a random 6-character alphanumeric code
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000); // 10 minutes from now
    
    // Store the code in memory
    activeLinkCodes.set(code, {
      code,
      userId,
      createdAt: now,
      expiresAt,
    });
    
    return NextResponse.json({
      success: true,
      code,
      expiresAt: expiresAt.toISOString(),
      userId,
    });
  } catch (error) {
    console.error('Error generating Telegram link code:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const code = url.searchParams.get('code');
    
    if (!code) {
      return NextResponse.json(
        { success: false, message: 'Code is required' },
        { status: 400 }
      );
    }
    
    const linkData = activeLinkCodes.get(code);
    
    if (!linkData) {
      return NextResponse.json(
        { success: false, message: 'Invalid or expired code' },
        { status: 404 }
      );
    }
    
    if (linkData.expiresAt < new Date()) {
      activeLinkCodes.delete(code);
      return NextResponse.json(
        { success: false, message: 'Code has expired' },
        { status: 410 }
      );
    }
    
    // For security, we'll delete the code once it's verified
    activeLinkCodes.delete(code);
    
    return NextResponse.json({
      success: true,
      userId: linkData.userId,
      message: 'Telegram account successfully linked',
    });
  } catch (error) {
    console.error('Error verifying Telegram link code:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
} 