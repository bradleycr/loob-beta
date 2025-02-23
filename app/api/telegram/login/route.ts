import { NextResponse } from 'next/server';
import { telegramEdgeCollection } from '@/lib/astraDB/edge';
import { verifyTelegramData } from '@/lib/telegram/auth';

export const runtime = 'edge';

export async function POST(req: Request) {
  try {
    const data = await req.json();
    
    // Verify the data from Telegram
    if (!verifyTelegramData(data)) {
      return NextResponse.json({ error: 'Invalid authentication data' }, { status: 401 });
    }

    const {
      id: telegramId,
      first_name: firstName,
      last_name: lastName,
      username,
      photo_url: photoUrl,
      auth_date: authDate
    } = data;

    if (!username) {
      return NextResponse.json({ 
        error: 'Username is required. Please set a username in Telegram first.' 
      }, { status: 400 });
    }

    const collection = await telegramEdgeCollection('usersandloobricates');
    
    // First check if there's an existing user with this Telegram ID
    const existingTelegramUsers = await collection.find({
      dataType: 'userAccount',
      telegramId: telegramId.toString()
    });

    if (existingTelegramUsers.length > 0) {
      // User already linked, just update their info
      await collection.updateOne(
        { _id: existingTelegramUsers[0]._id },
        {
          $set: {
            telegramUsername: username,
            telegramFirstName: firstName,
            telegramLastName: lastName,
            telegramPhotoUrl: photoUrl,
            lastLoginAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        }
      );

      return NextResponse.json({
        success: true,
        user: existingTelegramUsers[0]
      });
    }

    // Look for an existing LOOB user with matching username
    const existingUsers = await collection.find({
      dataType: 'userAccount',
      pseudonym: username
    });

    if (existingUsers.length > 0) {
      // Link Telegram to existing LOOB account
      const existingUser = existingUsers[0];
      await collection.updateOne(
        { _id: existingUser._id },
        {
          $set: {
            telegramId: telegramId.toString(),
            telegramUsername: username,
            telegramFirstName: firstName,
            telegramLastName: lastName,
            telegramPhotoUrl: photoUrl,
            lastLoginAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        }
      );

      return NextResponse.json({
        success: true,
        user: {
          ...existingUser,
          telegramId: telegramId.toString(),
          telegramUsername: username,
          telegramFirstName: firstName,
          telegramLastName: lastName,
          telegramPhotoUrl: photoUrl
        }
      });
    }

    // No matching user found
    return NextResponse.json({ 
      error: 'No LOOB account found with matching username. Please ensure your Telegram username matches your LOOB pseudonym.' 
    }, { status: 404 });

  } catch (error) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
} 