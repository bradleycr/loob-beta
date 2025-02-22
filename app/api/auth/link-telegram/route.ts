import { NextResponse } from 'next/server';
import { createHash, createHmac } from 'crypto';
import { getCollection } from '../../../../lib/astraDB';
import { baseLoobCompanion } from '../../../../lib/companions';

// Verify Telegram login widget data
function verifyTelegramData(data: any): boolean {
  console.log('[Telegram Auth] Verifying Telegram data');
  
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    console.error('[Telegram Auth] TELEGRAM_BOT_TOKEN is not set');
    throw new Error('TELEGRAM_BOT_TOKEN is not set');
  }

  const { hash, ...userData } = data;
  
  if (!hash) {
    console.error('[Telegram Auth] No hash provided in Telegram data');
    return false;
  }

  console.log('[Telegram Auth] Creating data check string');
  // Create data check string
  const dataCheckArr = Object.keys(userData)
    .sort()
    .map(key => `${key}=${userData[key]}`);
  
  const dataCheckString = dataCheckArr.join('\n');
  console.log('[Telegram Auth] Data check string:', dataCheckString);
  
  // Create secret key from bot token
  const secretKey = createHash('sha256')
    .update(process.env.TELEGRAM_BOT_TOKEN)
    .digest();
  
  // Calculate hash
  const calculatedHash = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');
  
  console.log('[Telegram Auth] Comparing hashes:', {
    provided: hash,
    calculated: calculatedHash
  });

  return calculatedHash === hash;
}

export async function POST(req: Request) {
  console.log('[Telegram Auth] Received link-telegram request');
  
  try {
    const body = await req.json();
    console.log('[Telegram Auth] Request body:', JSON.stringify(body, null, 2));

    const { userId, telegramData } = body;

    if (!userId || !telegramData) {
      console.error('[Telegram Auth] Missing required fields:', { userId: !!userId, telegramData: !!telegramData });
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Verify the data came from Telegram
    console.log('[Telegram Auth] Verifying Telegram data authenticity');
    if (!verifyTelegramData(telegramData)) {
      console.error('[Telegram Auth] Invalid Telegram data signature');
      return NextResponse.json(
        { error: 'Invalid authentication data' },
        { status: 401 }
      );
    }

    console.log('[Telegram Auth] Getting database collection');
    const collection = await getCollection('usersandloobricates');
    
    // Find the existing user by ID
    console.log('[Telegram Auth] Finding user by ID:', userId);
    const user = await collection.findOne({ _id: userId });
    
    if (!user) {
      console.error('[Telegram Auth] User not found:', userId);
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Check if Telegram ID is already linked to another account
    console.log('[Telegram Auth] Checking for existing Telegram ID:', telegramData.id);
    const existingTelegramUser = await collection.findOne({ 
      telegramId: telegramData.id.toString(),
      _id: { $ne: userId }
    });

    if (existingTelegramUser) {
      console.error('[Telegram Auth] Telegram ID already linked to another account');
      return NextResponse.json(
        { error: 'This Telegram account is already linked to another user' },
        { status: 409 }
      );
    }

    // Update user with Telegram data
    console.log('[Telegram Auth] Updating user with Telegram data');
    const updateResult = await collection.updateOne(
      { _id: userId },
      {
        $set: {
          telegramId: telegramData.id.toString(),
          telegramUsername: telegramData.username,
          telegramFirstName: telegramData.first_name,
          telegramLastName: telegramData.last_name,
          telegramPhotoUrl: telegramData.photo_url,
          updatedAt: new Date().toISOString(),
          isAnonymous: false
        }
      }
    );

    if (!updateResult.matchedCount) {
      console.error('[Telegram Auth] Failed to update user:', userId);
      return NextResponse.json(
        { error: 'Failed to update user' },
        { status: 500 }
      );
    }

    console.log('[Telegram Auth] Successfully linked Telegram account');
    return NextResponse.json({
      success: true,
      message: 'Telegram account linked successfully'
    });

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('[Telegram Auth] Error:', errorMessage);
    console.error('[Telegram Auth] Stack trace:', error instanceof Error ? error.stack : 'No stack trace');
    
    return NextResponse.json(
      { error: 'Failed to link Telegram account', details: errorMessage },
      { status: 500 }
    );
  }
} 