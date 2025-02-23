import { NextResponse } from 'next/server';
import { telegramEdgeCollection } from '@/lib/astraDB/edge';
import { verifyTelegramData } from '@/lib/telegram/auth';
import { verifyTelegramPassword } from '@/lib/crypto/edge';
import { TelegramUpdate, TelegramUser } from '@/lib/telegram/types';
import { isRateLimited } from '@/lib/telegram/rateLimit';

export const runtime = 'edge';

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN!;

// Edge-compatible Telegram API wrapper
async function sendTelegramMessage(chatId: number, text: string) {
  console.log(`Sending message to chat ${chatId}: ${text}`);
  const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: chatId,
      text: text,
      parse_mode: 'HTML',
    }),
  });

  if (!response.ok) {
    console.error(`Failed to send Telegram message: ${response.statusText}`);
    throw new Error(`Failed to send Telegram message: ${response.statusText}`);
  }

  return response.json();
}

// Store user state in database instead of memory
async function getUserState(chatId: number) {
  const collection = await telegramEdgeCollection('usersandloobricates');
  return await collection.findFirst({
    dataType: 'telegramState',
    chatId: chatId
  });
}

async function setUserState(chatId: number, state: any) {
  const collection = await telegramEdgeCollection('usersandloobricates');
  await collection.updateOne(
    { dataType: 'telegramState', chatId: chatId },
    { $set: { ...state, updatedAt: new Date().toISOString() } },
    { upsert: true }
  );
}

async function deleteUserState(chatId: number) {
  const collection = await telegramEdgeCollection('usersandloobricates');
  await collection.deleteOne({
    dataType: 'telegramState',
    chatId: chatId
  });
}

export async function POST(req: Request) {
  try {
    console.log('Received Telegram webhook request');
    const update = (await req.json()) as TelegramUpdate;
    console.log('Webhook update:', JSON.stringify(update, null, 2));
    
    const { message } = update;
    if (!message) {
      console.log('No message in update');
      return NextResponse.json({ ok: true });
    }

    const chatId = message.chat.id;
    console.log(`Processing message from chat ${chatId}`);

    // Check rate limit
    if (isRateLimited(chatId)) {
      console.warn(`Rate limit exceeded for chat ID: ${chatId}`);
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
    }

    const text = message.text;
    console.log(`Message text: ${text}`);

    // Handle commands
    if (text?.startsWith('/')) {
      await handleCommand(chatId, text);
      return NextResponse.json({ ok: true });
    }

    // Handle authentication flow
    await handleAuthFlow(chatId, text || '', message.from);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Telegram webhook error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function handleCommand(chatId: number, command: string) {
  console.log(`Handling command: ${command} for chat ${chatId}`);
  switch (command) {
    case '/start':
      await startAuthFlow(chatId);
      break;
    case '/cancel':
      await cancelAuthFlow(chatId);
      break;
    default:
      await sendTelegramMessage(chatId, 'Unknown command. Use /start to begin authentication.');
  }
}

async function startAuthFlow(chatId: number) {
  console.log(`Starting auth flow for chat ${chatId}`);
  await setUserState(chatId, { 
    step: 'awaiting_pseudonym', 
    attempts: 0,
    dataType: 'telegramState',
    chatId: chatId
  });
  await sendTelegramMessage(
    chatId,
    'Welcome to Loob! Please enter your pseudonym to authenticate:'
  );
}

async function cancelAuthFlow(chatId: number) {
  console.log(`Canceling auth flow for chat ${chatId}`);
  await deleteUserState(chatId);
  await sendTelegramMessage(
    chatId,
    'Authentication cancelled. Use /start to begin again.'
  );
}

async function handleAuthFlow(chatId: number, text: string, from: any) {
  console.log(`Handling auth flow for chat ${chatId} with text: ${text}`);
  const state = await getUserState(chatId);
  if (!state) {
    await sendTelegramMessage(
      chatId,
      'Please use /start to begin authentication.'
    );
    return;
  }

  try {
    switch (state.step) {
      case 'awaiting_pseudonym':
        await handlePseudonymStep(chatId, text, state);
        break;
      case 'awaiting_password':
        await handlePasswordStep(chatId, text, state, from);
        break;
    }
  } catch (error) {
    console.error('Error in auth flow:', error);
    await sendTelegramMessage(
      chatId,
      'An error occurred. Please try again or use /start to restart.'
    );
  }
}

async function handlePseudonymStep(chatId: number, pseudonym: string, state: any) {
  console.log(`Handling pseudonym step for chat ${chatId} with pseudonym: ${pseudonym}`);
  const collection = await telegramEdgeCollection('usersandloobricates');
  const users = await collection.find({
    pseudonym: pseudonym.trim(),
    dataType: 'userAccount'
  });
  const user = users[0];

  if (!user) {
    state.attempts++;
    if (state.attempts >= 3) {
      await deleteUserState(chatId);
      await sendTelegramMessage(
        chatId,
        'Too many failed attempts. Please use /start to try again.'
      );
      return;
    }
    await setUserState(chatId, state);
    await sendTelegramMessage(
      chatId,
      'Pseudonym not found. Please try again:'
    );
    return;
  }

  state.tempData = { pseudonym: pseudonym.trim() };
  state.step = 'awaiting_password';
  await setUserState(chatId, state);
  await sendTelegramMessage(
    chatId,
    'Please enter your password:'
  );
}

async function handlePasswordStep(chatId: number, password: string, state: any, from: any) {
  console.log(`Handling password step for chat ${chatId}`);
  const collection = await telegramEdgeCollection('usersandloobricates');
  const users = await collection.find({
    pseudonym: state.tempData?.pseudonym,
    dataType: 'userAccount'
  });
  const user = users[0];

  if (!user) {
    await deleteUserState(chatId);
    await sendTelegramMessage(
      chatId,
      'Authentication failed. Please use /start to try again.'
    );
    return;
  }

  const isValidPassword = await verifyTelegramPassword(password, user.password);
  if (!isValidPassword) {
    state.attempts++;
    if (state.attempts >= 3) {
      await deleteUserState(chatId);
      await sendTelegramMessage(
        chatId,
        'Too many failed attempts. Please use /start to try again.'
      );
      return;
    }
    await setUserState(chatId, state);
    await sendTelegramMessage(
      chatId,
      'Invalid password. Please try again:'
    );
    return;
  }

  // Link Telegram account
  await collection.updateOne(
    { _id: user._id },
    {
      $set: {
        telegramId: from.id.toString(),
        telegramUsername: from.username,
        telegramFirstName: from.first_name,
        telegramLastName: from.last_name,
        updatedAt: new Date().toISOString()
      }
    }
  );

  await deleteUserState(chatId);
  await sendTelegramMessage(
    chatId,
    '🎉 Successfully authenticated! Your Telegram account is now linked to your Loob account.\n\nYou can now use the bot to interact with your account and upload resources.'
  );
} 