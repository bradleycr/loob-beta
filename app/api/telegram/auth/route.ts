import { NextResponse } from 'next/server';
import { createHash, createHmac } from 'crypto';
import { getCollection } from '../../../../lib/astraDB';
import { baseLoobCompanion } from '../../../../lib/companions';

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