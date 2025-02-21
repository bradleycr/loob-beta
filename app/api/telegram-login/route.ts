import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { createClient } from '@vercel/kv';
import { createHash, createHmac } from 'crypto';
import { sendMessage } from '../../../lib/telegram';

const kv = createClient({
  url: process.env.KV_REST_API_URL!,
  token: process.env.KV_REST_API_TOKEN!,
});

function verifyTelegramData(data: any): boolean {
  const { hash, ...userData } = data;
  
  // Sort the object by key
  const sorted = Object.keys(userData)
    .sort()
    .reduce((acc, key) => ({ ...acc, [key]: userData[key] }), {});

  // Create the data check string
  const dataCheckString = Object.entries(sorted)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  // Create the secret key by getting an SHA256 hash of the bot token
  const secretKey = createHash('sha256')
    .update(process.env.TELEGRAM_BOT_TOKEN!)
    .digest();

  // Calculate the hash using HMAC-SHA256
  const calculatedHash = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  return calculatedHash === hash;
}

export async function POST(request: Request) {
  try {
    // Get the authenticated user
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get the Telegram data from the request
    const telegramData = await request.json();
    console.log('Received Telegram data:', telegramData);

    // Verify the Telegram data
    if (!verifyTelegramData(telegramData)) {
      return NextResponse.json({ error: 'Invalid Telegram data' }, { status: 400 });
    }

    // Check if this Telegram ID is already linked to another account
    const existingUserId = await kv.get(`telegram:${telegramData.id}`);
    if (existingUserId && existingUserId !== userId) {
      return NextResponse.json(
        { error: 'This Telegram account is already linked to another user' },
        { status: 409 }
      );
    }

    // Store the Telegram ID -> User ID mapping
    await kv.set(`telegram:${telegramData.id}`, userId);
    
    // Store the User ID -> Telegram ID mapping
    await kv.set(`user:${userId}:telegram`, telegramData.id);

    // Send a welcome message to the user via Telegram
    await sendMessage(telegramData.id, 
      "🎉 Your account has been successfully linked! You can now:\n\n" +
      "• Access your companions and resources\n" +
      "• Save chat history and preferences\n" +
      "• Get personalized recommendations\n\n" +
      "Just start chatting with me to begin!"
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in telegram-login:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
} 