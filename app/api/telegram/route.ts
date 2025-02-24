import { NextResponse } from 'next/server';
import { Telegraf, Context } from 'telegraf';
import { message } from 'telegraf/filters';
import { InlineKeyboardMarkup } from '@telegraf/types';
import { getCollection } from '../../../lib/astraDB';
import { createChatCompletionWithFallback } from '../chat/route';
import { baseLoobCompanion } from '../../../lib/companions';
import { ChatCompletionChunk } from 'openai/resources/chat';
import { Stream } from 'openai/streaming';
import generateDocContext from '../chat/generateDocContext';
import { AstraDB } from "@datastax/astra-db-ts";
import OpenAI from 'openai';
import { handleFileUpload, createResourceFromTelegram } from '../../../lib/telegram';

interface TogetherResponse extends Response {
  body: ReadableStream;
}

type ChatResponse = Stream<ChatCompletionChunk> | TogetherResponse;

// Initialize OpenAI and AstraDB
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN,
  process.env.ASTRA_DB_ENDPOINT,
  process.env.ASTRA_DB_NAMESPACE
);

// Initialize bot with your token
let bot: Telegraf;

// Helper function to get user session
async function getUserSession(telegramId: number) {
  const collection = await getCollection('usersandloobricates');
  const user = await collection.findOne({ telegramId: telegramId.toString() });
  
  if (!user) {
    return {
      isAnonymous: true,
      telegramId: telegramId.toString()
    };
  }
  
  return user;
}

// State management for resource upload flow
const uploadStates = new Map<number, {
  type: 'Location' | 'Talent' | 'Gear';
  step: 'title' | 'description' | 'photos' | 'tags' | 'location' | 'loobricate';
  data: any;
}>();

let webhookHandler: (req: Request) => Promise<NextResponse>;

try {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is not set');
  }
  if (!process.env.NEXT_PUBLIC_APP_URL) {
    throw new Error('NEXT_PUBLIC_APP_URL is not set');
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
  console.log('Telegram bot initialized');

  // Handle /start command
  bot.command('start', async (ctx) => {
    console.log('Received /start command from:', ctx.from);
    try {
      const user = await getUserSession(ctx.from.id);
      
      // Check if this is an auth success callback
      const args = ctx.message.text.split(' ');
      if (args[1] === 'auth_success') {
        const companion = user.activeCompanion || baseLoobCompanion;
        await ctx.reply(
          `✨ Yo! ${companion.name} here!\n\n` +
          "Your account is now linked! I'm your personal companion in the Loob space.\n\n" +
          "What would you like to do?",
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '💭 Chat with me', callback_data: 'chat' }],
                [{ text: '➕ Add Resource', callback_data: 'add_resource' }],
                [{ text: '🌐 Visit Loob', url: appUrl }]
              ]
            }
          }
        );
        return;
      }
      
      // Regular start command - focus on authentication first
      if (user.isAnonymous) {
        await ctx.reply(
          "👋 Hey! I'm your Loob companion.\n\n" +
          "To get started and unlock all features, you'll need to link your Loob account.\n\n" +
          "Click the button below to securely link your account using Telegram's official login:",
          {
            reply_markup: {
              inline_keyboard: [
                [{ 
                  text: '🔗 Link Your Account',
                  url: `${appUrl}/telegram-login?telegram_id=${ctx.from.id}`
                }]
              ]
            }
          }
        );
      } else {
        // User is already authenticated
        const companion = user.activeCompanion || baseLoobCompanion;
        await ctx.reply(
          `Hey ${user.telegramUsername || 'friend'}! ${companion.name} here 👋\n\n` +
          "What would you like to do?",
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '💭 Chat with me', callback_data: 'chat' }],
                [{ text: '➕ Add Resource', callback_data: 'add_resource' }],
                [{ text: '🌐 Visit Loob', url: appUrl }]
              ]
            }
          }
        );
      }
    } catch (error) {
      console.error('Error in /start command:', error);
      await ctx.reply(
        "Sorry, I encountered an error. Please try again later or contact support."
      );
    }
  });

  // Handle chat callback
  bot.action('chat', async (ctx) => {
    try {
      const user = await getUserSession(ctx.from!.id);
      
      if (user.isAnonymous) {
        await ctx.reply(
          "To chat with me, you'll need to link your Loob account first.\n\n" +
          "Click below to get started:",
          {
            reply_markup: {
              inline_keyboard: [
                [{ 
                  text: '🔗 Link Your Account',
                  url: `${appUrl}/telegram-login?telegram_id=${ctx.from!.id}`
                }]
              ]
            }
          }
        );
        return;
      }

      // Get the active companion's context
      const companion = user.activeCompanion || baseLoobCompanion;
      const context = await generateDocContext(companion, user.userId, user.pseudonym);

      await ctx.reply(
        "I'm all ears! What's on your mind?",
        {
          reply_markup: {
            force_reply: true
          }
        }
      );
    } catch (error) {
      console.error('Error in chat action:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
    }
  });

  // Handle text messages for chat
  bot.on(message('text'), async (ctx) => {
    try {
      const user = await getUserSession(ctx.from.id);
      
      if (user.isAnonymous) {
        await ctx.reply(
          "To chat with me, you'll need to link your Loob account first.\n\n" +
          "Click below to get started:",
          {
            reply_markup: {
              inline_keyboard: [
                [{ 
                  text: '🔗 Link Your Account',
                  url: `${appUrl}/telegram-login?telegram_id=${ctx.from.id}`
                }]
              ]
            }
          }
        );
        return;
      }

      const companion = user.activeCompanion || baseLoobCompanion;
      const context = await generateDocContext(companion, user.userId, user.pseudonym);

      // Get chat response from OpenAI
      const response = await createChatCompletionWithFallback([
        { role: "system", content: context },
        { role: "user", content: ctx.message.text }
      ]);

      if (response && typeof response === 'string') {
        await ctx.reply(response, {
          parse_mode: 'Markdown',
          reply_to_message_id: ctx.message.message_id
        } as any); // Type assertion needed for Telegraf types
      } else {
        throw new Error('Failed to get response from AI');
      }
    } catch (error) {
      console.error('Error handling message:', error);
      await ctx.reply(
        "Sorry, I encountered an error processing your message. Please try again later.",
        { reply_to_message_id: ctx.message.message_id } as any // Type assertion needed for Telegraf types
      );
    }
  });

  // Create webhook handler
  webhookHandler = async (req: Request) => {
    try {
      const body = await req.json();
      console.log('Received webhook update:', body);
      await bot.handleUpdate(body);
      return NextResponse.json({ ok: true });
    } catch (error) {
      console.error('Error in webhook handler:', error);
      return NextResponse.json({ ok: false });
    }
  };

} catch (error) {
  console.error('Error initializing Telegram bot:', error);
  throw error;
}

// Export the webhook handler
export async function POST(req: Request) {
  return webhookHandler(req);
}

// Export route handlers
export async function GET(req: Request) {
  try {
    const botInfo = await bot.telegram.getMe();
    const webhookInfo = await bot.telegram.getWebhookInfo();
    
    return NextResponse.json({
      ok: true,
      message: 'Telegram webhook endpoint is active',
      bot_info: botInfo,
      webhook_info: webhookInfo,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date().toISOString()
    }, {
      status: 500
    });
  }
}

// Add HEAD handler for webhook verification
export async function HEAD() {
  return new Response(null, { status: 200 });
}

// Export bot instance for use in other files
export { bot }; 