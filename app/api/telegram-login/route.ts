import { NextResponse } from 'next/server';
import { getCollection } from '../../../lib/astraDB';
import { createHash, createHmac } from 'crypto';

// Verify Telegram login data
function verifyTelegramData(data: any): boolean {
  const { hash, ...userData } = data;
  
  // Sort keys alphabetically
  const dataCheckString = Object.keys(userData)
    .sort()
    .map(key => `${key}=${userData[key]}`)
    .join('\n');
  
  // Create secret key from bot token
  const secretKey = createHash('sha256')
    .update(process.env.TELEGRAM_BOT_TOKEN!)
    .digest();
  
  // Calculate hash
  const calculatedHash = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');
  
  return calculatedHash === hash;
}

export async function POST(req: Request) {
  try {
    const data = await req.json();
    
    // Verify the data came from Telegram
    if (!verifyTelegramData(data)) {
      return NextResponse.json(
        { error: 'Invalid authentication data' },
        { status: 400 }
      );
    }

    const collection = await getCollection('telegram_links');
    
    // Check if this Telegram account is already linked
    const existingLink = await collection.findOne({
      telegramUserId: data.id.toString()
    });

    if (existingLink) {
      return NextResponse.json(
        { error: 'Telegram account already linked' },
        { status: 400 }
      );
    }

    // Store the link
    await collection.insertOne({
      telegramUserId: data.id.toString(),
      username: data.username,
      firstName: data.first_name,
      lastName: data.last_name,
      photoUrl: data.photo_url,
      authDate: new Date(data.auth_date * 1000),
      createdAt: new Date().toISOString()
    });

    return NextResponse.json({ 
      success: true,
      message: 'Telegram account linked successfully'
    });
    
  } catch (error) {
    console.error('Error linking Telegram account:', error);
    return NextResponse.json(
      { error: 'Failed to link account' },
      { status: 500 }
    );
  }
} 