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
import { OpenAI } from 'openai';
import { handleFileUpload, createResourceFromTelegram } from '../../../lib/telegram';
import { astraDb } from '../../../lib/astraDB';

interface TogetherResponse extends Response {
  body: ReadableStream;
}

type ChatResponse = Stream<ChatCompletionChunk> | TogetherResponse;

// Initialize OpenAI
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Define user session types
interface BaseUserSession {
  needsAuth: boolean;
}

interface AnonymousUserSession extends BaseUserSession {
  isAnonymous: true;
  telegramId: string;
  needsAuth: true;
}

interface AuthenticatedUserSession extends BaseUserSession {
  isAnonymous: false;
  userId: string;
  telegramId: string;
  pseudonym?: string;
  activeCompanion?: any;
  needsAuth: false;
}

type UserSession = AnonymousUserSession | AuthenticatedUserSession;

// Initialize bot with your token
let bot: Telegraf;

// Enhanced helper function to get user session with more context
async function getUserSession(telegramId: number): Promise<UserSession> {
  const collection = await getCollection('usersandloobricates');
  const user = await collection.findOne({ telegramId: telegramId.toString() });
  
  if (!user) {
    return {
      isAnonymous: true,
      telegramId: telegramId.toString(),
      needsAuth: true
    };
  }
  
  return {
    ...user,
    isAnonymous: false,
    needsAuth: false
  } as AuthenticatedUserSession;
}

// Helper function to send authentication prompt
async function sendAuthPrompt(ctx: any, telegramId: number) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  return await ctx.reply(
    "🔐 To get the most out of our conversation and access all features, please link your Loob account:\n\n" +
    "✨ Benefits of linking your account:\n" +
    "• Access to your personal AI companion\n" +
    "• Upload resources directly from Telegram\n" +
    "• Connect with your long-term memory\n" +
    "• Sync preferences across platforms\n\n" +
    "Click below to securely connect:",
    {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [{ 
            text: '🔗 Link Your Loob Account',
            url: `${appUrl}/telegram-login?telegram_id=${telegramId}`
          }],
          [{ text: '🌐 Visit Loob Web', url: appUrl }]
        ]
      }
    }
  );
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
          "You now have full access to all features including:\n" +
          "• Your personal AI companion\n" +
          "• Resource uploading\n" +
          "• Long-term memory access\n\n" +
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
        return;
      }
      
      // Regular start command - focus on authentication first
      if (user.needsAuth) {
        await sendAuthPrompt(ctx, ctx.from.id);
      } else {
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
      
      if (user.needsAuth) {
        await sendAuthPrompt(ctx, ctx.from!.id);
        return;
      }

      // Get the active companion's context
      const companion = !user.isAnonymous ? user.activeCompanion || baseLoobCompanion : baseLoobCompanion;
      const context = await generateDocContext(
        "Starting chat session",
        astraDb,
        openai,
        companion.contextPath,
        companion.id || 'base-loob'
      );

      await ctx.reply(
        "I'm ready to chat! Remember, since your account is linked, I can:\n" +
        "• Access your personal preferences\n" +
        "• Reference our previous conversations\n" +
        "• Help you manage resources\n\n" +
        "What's on your mind?",
        {
          parse_mode: 'HTML',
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
      
      // If user isn't authenticated and message suggests resource management
      const resourceKeywords = ['add', 'upload', 'share', 'post', 'new'];
      if (user.needsAuth && resourceKeywords.some(keyword => 
        ctx.message.text.toLowerCase().includes(keyword))) {
        await ctx.reply(
          "I notice you're trying to manage resources. To do that, you'll need to link your account first.\n\n" +
          "This ensures your uploads are properly associated with your profile and you can manage them later.",
          { 
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [{ 
                  text: '🔗 Link Your Account',
                  url: `${process.env.NEXT_PUBLIC_APP_URL}/telegram-login?telegram_id=${ctx.from.id}`
                }]
              ]
            }
          }
        );
        await sendAuthPrompt(ctx, ctx.from.id);
        return;
      }
      
      // If user isn't authenticated, remind them periodically
      if (user.needsAuth && Math.random() < 0.2) { // 20% chance to show auth prompt
        await ctx.reply(
          "👋 Quick reminder: Linking your account will give you access to more features and personalized responses.",
          { 
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [{ 
                  text: '🔗 Link Your Account',
                  url: `${process.env.NEXT_PUBLIC_APP_URL}/telegram-login?telegram_id=${ctx.from.id}`
                }]
              ]
            }
          }
        );
        await sendAuthPrompt(ctx, ctx.from.id);
        return;
      }

      const companion = !user.isAnonymous ? user.activeCompanion || baseLoobCompanion : baseLoobCompanion;
      
      // Generate context for the message
      const context = await generateDocContext(
        ctx.message.text,
        astraDb,
        openai,
        companion.contextPath,
        companion.id || 'base-loob'
      );

      const messages = [
        { 
          role: "system", 
          content: companion.systemPrompt + (user.needsAuth ? 
            "\nNote: This user hasn't linked their account yet. Encourage them to do so for full features." : 
            "\nUser is authenticated and has full access to features.") +
            (context ? `\n\nHere is some relevant context from the knowledge base:\n${context}` : '')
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

  // Handle add_resource callback
  bot.action('add_resource', async (ctx) => {
    try {
      const user = await getUserSession(ctx.from!.id);
      
      if (user.needsAuth) {
        await ctx.reply(
          "To add resources, you'll need to link your Loob account first.\n\n" +
          "This ensures your uploads are properly associated with your profile.",
          { parse_mode: 'HTML' }
        );
        await sendAuthPrompt(ctx, ctx.from!.id);
        return;
      }

      // Start resource upload flow
      await ctx.reply(
        "What type of resource would you like to add?\n\n" +
        "• 🏢 Location/Venue\n" +
        "• 🎨 Talent/Service\n" +
        "• 🎥 Gear/Equipment",
        {
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [{ text: '🏢 Location/Venue', callback_data: 'resource_type_location' }],
              [{ text: '🎨 Talent/Service', callback_data: 'resource_type_talent' }],
              [{ text: '🎥 Gear/Equipment', callback_data: 'resource_type_gear' }]
            ]
          }
        }
      );
    } catch (error) {
      console.error('Error in add_resource action:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
    }
  });

  // Handle resource type selection
  bot.action(/resource_type_(location|talent|gear)/, async (ctx) => {
    try {
      const user = await getUserSession(ctx.from!.id);
      if (user.needsAuth) {
        await sendAuthPrompt(ctx, ctx.from!.id);
        return;
      }

      const type = ctx.match[1].charAt(0).toUpperCase() + ctx.match[1].slice(1);
      uploadStates.set(ctx.from!.id, {
        type: type as 'Location' | 'Talent' | 'Gear',
        step: 'title',
        data: {}
      });

      await ctx.reply(
        `Great! Let's add a new ${type}.\n\n` +
        "What's the title or name of this resource?",
        { parse_mode: 'HTML' }
      );
    } catch (error) {
      console.error('Error handling resource type selection:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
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