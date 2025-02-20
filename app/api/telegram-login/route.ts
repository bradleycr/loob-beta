import { NextResponse } from 'next/server';
import { getCollection } from '../../../lib/astraDB';
import { sessions } from '../telegram/route';
import { bot } from '../telegram/route';
import { auth } from '@clerk/nextjs';
import crypto from 'crypto';

// Verify Telegram login data
function verifyTelegramData(data: any): boolean {
  const { hash, ...userData } = data;
  if (!hash) return false;

  // Create a sorted array of key=value strings
  const dataCheckString = Object.entries(userData)
    .filter(([_, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  // Create a secret key using SHA256
  const secretKey = crypto
    .createHash('sha256')
    .update(process.env.TELEGRAM_BOT_TOKEN || '')
    .digest();

  // Calculate hash using HMAC SHA256
  const calculatedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  return calculatedHash === hash;
}

export async function POST(req: Request) {
  try {
    const telegramUser = await req.json();
    console.log('Received Telegram user data:', telegramUser);

    // Verify the data came from Telegram
    if (!verifyTelegramData(telegramUser)) {
      console.error('Invalid Telegram authentication data');
      return NextResponse.json(
        { error: 'Invalid authentication data' },
        { status: 400 }
      );
    }

    // Get the authenticated user
    const { userId } = auth();
    if (!userId) {
      console.error('No authenticated user found');
      return NextResponse.json(
        { error: 'You must be logged in to link your Telegram account' },
        { status: 401 }
      );
    }

    // Get or create session
    if (!sessions[telegramUser.id]) {
      sessions[telegramUser.id] = {
        step: 'idle',
        data: {},
        messages: [],
        userId: userId,
        activeCompanion: null
      };
    }

    // Update user in database
    const collection = await getCollection('usersandloobricates');
    
    // First check if this Telegram ID is already linked to another account
    const existingLink = await collection.findOne({ 
      telegramId: telegramUser.id.toString(),
      _id: { $ne: userId } // Not the current user
    });

    if (existingLink) {
      console.error('Telegram ID already linked to another account');
      return NextResponse.json(
        { error: 'This Telegram account is already linked to a different Loob account' },
        { status: 400 }
      );
    }

    // Update the user's record
    await collection.updateOne(
      { _id: userId },
      {
        $set: {
          telegramId: telegramUser.id.toString(),
          telegramFirstName: telegramUser.first_name,
          telegramLastName: telegramUser.last_name || null,
          telegramUsername: telegramUser.username || null,
          telegramPhotoUrl: telegramUser.photo_url || null,
          updatedAt: new Date().toISOString()
        }
      }
    );

    // Send welcome message to user via bot
    try {
      await bot.telegram.sendMessage(
        telegramUser.id,
        'Your Loob account has been successfully linked! 🎉\n\n' +
        'What would you like to do?',
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '📝 Add Resource', callback_data: 'add_resource' }],
              [{ text: '🔍 View My Resources', callback_data: 'view_resources' }],
              [{ text: '💬 Chat', callback_data: 'chat' }]
            ]
          }
        }
      );
    } catch (error) {
      console.error('Failed to send welcome message:', error);
      // Don't fail the request if message sending fails
    }

    return NextResponse.json({
      success: true,
      message: 'Telegram account linked successfully'
    });

  } catch (error) {
    console.error('Error in telegram-login:', error);
    return NextResponse.json(
      {
        error: 'Failed to process Telegram login',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
} 