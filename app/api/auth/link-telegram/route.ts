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
    const { userId, telegramData } = await req.json();
    
    // Verify the data came from Telegram
    if (!verifyTelegramData(telegramData)) {
      return NextResponse.json({ error: 'Invalid authentication data' }, { status: 401 });
    }

    const collection = await getCollection('usersandloobricates');
    
    // Find the existing user by ID
    const user = await collection.findOne({ _id: userId });
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Update user with Telegram data
    await collection.updateOne(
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

    // Also update any existing Telegram user record to point to this user
    await collection.updateOne(
      { telegramId: telegramData.id.toString(), _id: { $ne: userId } },
      {
        $set: {
          linkedUserId: userId,
          updatedAt: new Date().toISOString()
        }
      }
    );

    return NextResponse.json({
      success: true,
      message: 'Telegram account linked successfully'
    });

  } catch (error) {
    console.error('Error linking Telegram account:', error);
    return NextResponse.json(
      { error: 'Failed to link Telegram account' },
      { status: 500 }
    );
  }
} 