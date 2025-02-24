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
        await ctx.reply(
          "🎉 Your account has been successfully linked!\n\n" +
          "You now have full access to all features. What would you like to do?",
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '💭 Chat with AI', callback_data: 'chat' }],
                [{ text: '➕ Add Resource', callback_data: 'add_resource' }],
                [{ text: '🌐 Visit Loob Web', url: appUrl }]
              ]
            }
          }
        );
        return;
      }
      
      // Regular start command - focus on authentication first
      if (user.isAnonymous) {
        await ctx.reply(
          "👋 Welcome to Loob!\n\n" +
          "To get started and access all features, you'll need to link your Loob account.\n\n" +
          "Click the button below to securely connect using Telegram Login:",
          {
            reply_markup: {
              inline_keyboard: [
                [{ 
                  text: '🔗 Link Your Account',
                  url: `${appUrl}/telegram-login?telegram_id=${ctx.from.id}`
                }],
                [{ text: '🌐 Visit Loob Web', url: appUrl }]
              ]
            }
          }
        );
      } else {
        // User is already authenticated
        const companion = user.activeCompanion || baseLoobCompanion;
        await ctx.reply(
          `Welcome back ${user.pseudonym || 'friend'}! 👋\n\n` +
          "What would you like to do?",
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '💭 Chat with AI', callback_data: 'chat' }],
                [{ text: '➕ Add Resource', callback_data: 'add_resource' }],
                [{ text: '🌐 Visit Loob Web', url: appUrl }]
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
          "👋 To chat with me, you'll need to link your Loob account first.\n\n" +
          "Click the button below to get started:",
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
      const messages = [
        { 
          role: "system", 
          content: companion.systemPrompt 
        },
        { 
          role: "user", 
          content: ctx.message.text 
        }
      ];

      // Get chat response from OpenAI with proper streaming handling
      const { type, response, model } = await createChatCompletionWithFallback(messages);
      console.log(`Using model: ${model}`);

      let fullResponse = '';
      
      if (type === 'openai') {
        for await (const chunk of response as any) {
          const content = chunk.choices[0]?.delta?.content || '';
          fullResponse += content;
        }
      } else {
        // Handle Together.ai response
        const reader = (response as Response).body?.getReader();
        const decoder = new TextDecoder();
        
        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            const chunk = decoder.decode(value);
            const lines = chunk.split('\n');
            
            for (const line of lines) {
              if (line.startsWith('data: ')) {
                const data = line.slice(6);
                if (data === '[DONE]') break;
                
                try {
                  const json = JSON.parse(data);
                  fullResponse += json.choices?.[0]?.delta?.content || '';
                } catch (e) {
                  console.error('Error parsing chunk:', e);
                }
              }
            }
          }
        }
      }

      if (fullResponse) {
        await ctx.reply(fullResponse, {
          parse_mode: 'Markdown',
          reply_to_message_id: ctx.message.message_id
        } as any);
      } else {
        throw new Error('No response generated from AI');
      }
    } catch (error) {
      console.error('Error handling message:', error);
      await ctx.reply(
        "Sorry, I encountered an error processing your message. Please try again later.",
        { reply_to_message_id: ctx.message.message_id } as any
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