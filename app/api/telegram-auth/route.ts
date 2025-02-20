import { NextResponse } from 'next/server';
import { getCollection } from '../../../lib/astraDB';
import { sessions } from '../telegram/route';
import { config } from '../../../lib/config';

export async function POST(req: Request) {
  try {
    const { token, userId } = await req.json();

    if (!token || !userId) {
      return NextResponse.json(
        { error: 'Missing token or userId' },
        { status: 400 }
      );
    }

    // Find the Telegram session with this token
    const telegramUserId = Object.entries(sessions).find(
      ([_, session]) => session.data.loginToken === token
    )?.[0];

    if (!telegramUserId) {
      return NextResponse.json(
        { error: 'Invalid or expired token' },
        { status: 400 }
      );
    }

    // Update the session with the user ID
    sessions[parseInt(telegramUserId)].userId = userId;

    // Store the Telegram-Loob account link in AstraDB
    const collection = await getCollection('telegram_links');
    await collection.insertOne({
      telegramUserId,
      userId,
      createdAt: new Date().toISOString()
    });

    return NextResponse.json({ 
      success: true,
      message: 'Telegram account linked successfully'
    });
  } catch (error) {
    console.error('Error linking Telegram account:', error);
    return NextResponse.json(
      { 
        error: 'Failed to link Telegram account',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
} 