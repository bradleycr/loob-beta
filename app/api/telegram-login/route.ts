import { NextResponse } from 'next/server';
import { getCollection } from '../../../lib/astraDB';
import { sessions } from '../telegram/route';
import { bot } from '../telegram/route';

export async function POST(req: Request) {
  try {
    const telegramUser = await req.json();

    // Validate Telegram data
    if (!telegramUser.id || !telegramUser.first_name) {
      return NextResponse.json(
        { error: 'Invalid Telegram user data' },
        { status: 400 }
      );
    }

    // Get or create session
    if (!sessions[telegramUser.id]) {
      sessions[telegramUser.id] = {
        step: 'idle',
        data: {},
        messages: [],
      };
    }

    // Update user in database
    const collection = await getCollection('usersandloobricates');
    await collection.updateOne(
      { telegramId: telegramUser.id.toString() },
      {
        $set: {
          telegramId: telegramUser.id.toString(),
          telegramFirstName: telegramUser.first_name,
          telegramLastName: telegramUser.last_name || null,
          telegramUsername: telegramUser.username || null,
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