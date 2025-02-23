import { NextResponse } from 'next/server';
import { Telegram } from 'telegraf';
import { getCollection } from '@/lib/astraDB';
import { verifyTelegramData } from '@/lib/telegram/auth';
import bcrypt from 'bcryptjs';

export const runtime = 'edge';

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN!;
const telegram = new Telegram(TELEGRAM_BOT_TOKEN);

// Store user states in memory (consider using Redis for production)
const userStates = new Map<number, {
  step: 'start' | 'awaiting_pseudonym' | 'awaiting_password' | 'complete';
  attempts: number;
  tempData?: {
    pseudonym?: string;
  };
}>();

export async function POST(req: Request) {
  try {
    const update = await req.json();
    
    // Verify webhook authenticity
    if (!verifyTelegramWebhook(update)) {
      return NextResponse.json({ error: 'Invalid webhook data' }, { status: 401 });
    }

    const { message } = update;
    if (!message) {
      return NextResponse.json({ ok: true });
    }

    const chatId = message.chat.id;
    const text = message.text;

    // Handle commands
    if (text?.startsWith('/')) {
      await handleCommand(chatId, text);
      return NextResponse.json({ ok: true });
    }

    // Handle authentication flow
    await handleAuthFlow(chatId, text, message.from);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Telegram webhook error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function handleCommand(chatId: number, command: string) {
  switch (command) {
    case '/start':
      await startAuthFlow(chatId);
      break;
    case '/cancel':
      await cancelAuthFlow(chatId);
      break;
    default:
      await telegram.sendMessage(chatId, 'Unknown command. Use /start to begin authentication.');
  }
}

async function startAuthFlow(chatId: number) {
  userStates.set(chatId, { step: 'awaiting_pseudonym', attempts: 0 });
  await telegram.sendMessage(
    chatId,
    'Welcome to Loob! Please enter your pseudonym to authenticate:'
  );
}

async function cancelAuthFlow(chatId: number) {
  userStates.delete(chatId);
  await telegram.sendMessage(
    chatId,
    'Authentication cancelled. Use /start to begin again.'
  );
}

async function handleAuthFlow(chatId: number, text: string, from: any) {
  const state = userStates.get(chatId);
  if (!state) {
    await telegram.sendMessage(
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
    await telegram.sendMessage(
      chatId,
      'An error occurred. Please try again or use /start to restart.'
    );
  }
}

async function handlePseudonymStep(chatId: number, pseudonym: string, state: any) {
  const collection = await getCollection('usersandloobricates');
  const user = await collection.findOne({
    pseudonym: pseudonym.trim(),
    dataType: 'userAccount'
  });

  if (!user) {
    state.attempts++;
    if (state.attempts >= 3) {
      userStates.delete(chatId);
      await telegram.sendMessage(
        chatId,
        'Too many failed attempts. Please use /start to try again.'
      );
      return;
    }
    await telegram.sendMessage(
      chatId,
      'Pseudonym not found. Please try again:'
    );
    return;
  }

  state.tempData = { pseudonym: pseudonym.trim() };
  state.step = 'awaiting_password';
  await telegram.sendMessage(
    chatId,
    'Please enter your password:'
  );
}

async function handlePasswordStep(chatId: number, password: string, state: any, from: any) {
  const collection = await getCollection('usersandloobricates');
  const user = await collection.findOne({
    pseudonym: state.tempData?.pseudonym,
    dataType: 'userAccount'
  });

  if (!user) {
    userStates.delete(chatId);
    await telegram.sendMessage(
      chatId,
      'Authentication failed. Please use /start to try again.'
    );
    return;
  }

  const isValidPassword = await bcrypt.compare(password, user.password);
  if (!isValidPassword) {
    state.attempts++;
    if (state.attempts >= 3) {
      userStates.delete(chatId);
      await telegram.sendMessage(
        chatId,
        'Too many failed attempts. Please use /start to try again.'
      );
      return;
    }
    await telegram.sendMessage(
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

  userStates.delete(chatId);
  await telegram.sendMessage(
    chatId,
    '🎉 Successfully authenticated! Your Telegram account is now linked to your Loob account.\n\nYou can now use the bot to interact with your account and upload resources.'
  );
}

function verifyTelegramWebhook(update: any): boolean {
  // Basic verification of update structure
  if (!update || !update.message || !update.message.chat || !update.message.from) {
    return false;
  }

  // Verify the chat ID is a number
  if (typeof update.message.chat.id !== 'number') {
    return false;
  }

  // Add more verification as needed
  return true;
} 