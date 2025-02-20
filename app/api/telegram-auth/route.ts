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

    // Get the user from usersandloobricates collection
    const usersCollection = await getCollection('usersandloobricates');
    const user = await usersCollection.findOne({ _id: userId });

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Update user with Telegram info
    await usersCollection.updateOne(
      { _id: userId },
      {
        $set: {
          telegramId: telegramUserId,
          updatedAt: new Date().toISOString()
        }
      }
    );

    // Update the session with the user ID
    sessions[parseInt(telegramUserId)].userId = userId;

    return NextResponse.json({ 
      success: true,
      message: 'Telegram account linked successfully',
      user: {
        id: user._id,
        pseudonym: user.pseudonym,
        email: user.email,
        phone: user.phone
      }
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