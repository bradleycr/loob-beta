import { NextResponse } from 'next/server';
import { createHash, createHmac } from 'crypto';
import { getCollection } from '../../../../lib/astraDB';
import { baseLoobCompanion } from '../../../../lib/companions';
import { telegramEdgeCollection } from '@/lib/astraDB/edge';
import { verifyTelegramData } from '@/lib/telegram/auth';
import { cookies } from 'next/headers';

// Verify Telegram login widget data
function verifyTelegramData(data: any): boolean {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is not set');
  }

  const { hash, ...userData } = data;
  
  // Create data check string
  const dataCheckArr = Object.keys(userData)
    .sort()
    .map(key => `${key}=${userData[key]}`);
  
  const dataCheckString = dataCheckArr.join('\n');
  
  // Create secret key from bot token
  const secretKey = createHash('sha256')
    .update(process.env.TELEGRAM_BOT_TOKEN)
    .digest();
  
  // Calculate hash
  const calculatedHash = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');
  
  return calculatedHash === hash;
}

export const runtime = 'edge';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const data = Object.fromEntries(url.searchParams);
    
    // Verify the data from Telegram
    if (!verifyTelegramData(data)) {
      return new Response('Invalid authentication data', {
        status: 401,
        headers: {
          'Location': '/telegram/login?error=invalid_auth'
        }
      });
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
      return Response.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/telegram/login?error=username_required`
      );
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

      // Set auth cookie and redirect to success page
      cookies().set('telegram_auth', JSON.stringify({
        id: telegramId,
        username,
        auth_date: authDate
      }), { 
        secure: true,
        httpOnly: true,
        sameSite: 'lax'
      });

      return Response.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/telegram/success`
      );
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

      // Set auth cookie and redirect to success page
      cookies().set('telegram_auth', JSON.stringify({
        id: telegramId,
        username,
        auth_date: authDate
      }), { 
        secure: true,
        httpOnly: true,
        sameSite: 'lax'
      });

      return Response.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/telegram/success`
      );
    }

    // No matching user found
    return Response.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/telegram/login?error=no_matching_account`
    );

  } catch (error) {
    return Response.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/telegram/login?error=server_error`
    );
  }
}

export async function POST(req: Request) {
  try {
    const telegramData = await req.json();
    
    // Verify the data came from Telegram
    if (!verifyTelegramData(telegramData)) {
      return NextResponse.json({ error: 'Invalid authentication data' }, { status: 401 });
    }

    const collection = await getCollection('usersandloobricates');
    
    // Check if user exists by Telegram ID
    let user = await collection.findOne({ telegramId: telegramData.id.toString() });
    
    if (user) {
      // Update existing user with latest Telegram data
      await collection.updateOne(
        { telegramId: telegramData.id.toString() },
        {
          $set: {
            telegramUsername: telegramData.username,
            telegramFirstName: telegramData.first_name,
            telegramLastName: telegramData.last_name,
            telegramPhotoUrl: telegramData.photo_url,
            updatedAt: new Date().toISOString(),
            isAnonymous: false
          }
        }
      );
    } else {
      // Create new user
      user = {
        telegramId: telegramData.id.toString(),
        telegramUsername: telegramData.username,
        telegramFirstName: telegramData.first_name,
        telegramLastName: telegramData.last_name,
        telegramPhotoUrl: telegramData.photo_url,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        activeCompanion: baseLoobCompanion,
        discoveredCompanions: ['base-loob'],
        isAnonymous: false
      };
      await collection.insertOne(user);
    }

    // Get updated user data
    user = await collection.findOne({ telegramId: telegramData.id.toString() });

    return NextResponse.json({
      success: true,
      user: {
        id: user.telegramId,
        pseudonym: user.telegramUsername || `User${user.telegramId}`,
        email: null, // Telegram doesn't provide email
        phone: null, // We don't store phone numbers
        isAnonymous: false,
        activeCompanion: user.activeCompanion,
        discoveredCompanions: user.discoveredCompanions,
        connectedLoobricates: user.connectedLoobricates || []
      }
    });

  } catch (error) {
    console.error('Error in Telegram authentication:', error);
    return NextResponse.json(
      { error: 'Authentication failed' },
      { status: 500 }
    );
  }
} 