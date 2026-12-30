import { openai } from '../../../lib/openai-client';
import { NextResponse } from 'next/server';
import { Telegraf, Context } from 'telegraf';
import { message } from 'telegraf/filters';
import { InlineKeyboardMarkup } from '@telegraf/types';
import { getCollection } from '../../../lib/astradb';
import { createChatCompletionWithFallback } from '../chat/route';
import { baseLoobCompanion, getCompanionById } from '../../../lib/companions';
import { generateSystemPrompt } from '../../../lib/companions/companionSystem';
import { ChatCompletionChunk } from 'openai/resources/chat';
import { Stream } from 'openai/streaming';
import generateDocContext from '../chat/generateDocContext';
import { handleFileUpload, createResourceFromTelegram } from '../../../lib/telegram';
import { astraDb } from '../../../lib/astradb';
import { getDb } from '../../../lib/db';
import { consumeTelegramLinkCode, linkTelegramAccount } from '../../../lib/telegramLink';

// Build the companion-specific RAG context generator, mirroring app/api/chat/route.ts.
// Falls back to the base generator when a companion has no specialised one.
async function buildDocContextGenerator(companion: { id?: string }) {
  try {
    const ContextGeneratorClass = await import(`@/lib/companions/contextGenerators/${companion.id}Context`)
      .then((module) => module.default)
      .catch(() =>
        import('@/lib/companions/contextGenerators/baseContext').then((module) => module.default)
      );
    return new ContextGeneratorClass(getDb() as any, openai as any);
  } catch (error) {
    console.error('Failed to build context generator:', error);
    return undefined;
  }
}

interface TogetherResponse extends Response {
  body: ReadableStream;
}

type ChatResponse = Stream<ChatCompletionChunk> | TogetherResponse;

// Initialize OpenAI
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
  const user = await collection.findOne({ 
    telegramId: telegramId.toString(),
    dataType: 'userAccount' // Ensure we only get actual user accounts
  });
  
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

// Helper function to send authentication prompt with multiple options
async function sendAuthPrompt(ctx: any, telegramId: number) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  return await ctx.reply(
    "🔐 Link your Loob account to unlock all features:\n\n" +
    "• Personal AI companion\n" +
    "• Resource management\n" +
    "• Cross-platform sync\n" +
    "• Long-term memory\n\n" +
    "Choose a linking method:",
    {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [{ 
            text: '🔗 Link with Telegram Login',
            url: `${appUrl}/telegram-login?telegram_id=${telegramId}`
          }],
          [{ 
            text: '📱 Link with Code',
            callback_data: 'link_with_code'
          }]
        ]
      }
    }
  );
}

// Helper function to show main menu
async function showMainMenu(ctx: any, user: UserSession) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const buttons = [
    [{ text: '💭 Chat with AI', callback_data: 'chat' }],
    [{ text: '🔗 Link Account', callback_data: 'show_auth_options' }],
    [{ text: '🌐 Visit Loob Web', url: appUrl }]
  ];
  
  if (!user.needsAuth) {
    buttons.splice(1, 0, [{ text: '➕ Add Resource', callback_data: 'add_resource' }]);
  }

  return ctx.reply(
    user.needsAuth ?
      "Welcome to Loob! 👋\n\n" +
      "Link your account to unlock all features including:\n" +
      "• Personal AI companion\n" +
      "• Resource management\n" +
      "• Cross-platform sync" :
      `Welcome back ${user.pseudonym || 'friend'}! 👋\n\n` +
      "What would you like to do?",
    {
      reply_markup: {
        inline_keyboard: buttons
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

// Redeem a link code sent in Telegram and reply with the outcome.
// Codes are issued by the web app in the shared `telegramLinkCodes` collection.
async function replyWithLinkResult(ctx: Context, rawCode: string) {
  if (!ctx.from) return;

  await ctx.reply(
    "I received your code. Verifying...",
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: '❌ Cancel', callback_data: 'cancel_link' }]
        ]
      }
    }
  );

  const result = await consumeTelegramLinkCode(rawCode);

  if (result.status === 'ok') {
    const success = await linkTelegramAccount(result.userId, ctx.from.id);

    if (success) {
      await ctx.reply(
        "🎉 Success! Your Telegram account has been linked.\n\n" +
        "You now have full access to all features including:\n" +
        "• Your personal AI companion\n" +
        "• Resource management\n" +
        "• Cross-platform sync\n\n" +
        "What would you like to do?",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '💭 Start Chatting', callback_data: 'chat' }]
            ]
          }
        }
      );

      // Create authenticated session
      const authenticatedUser: AuthenticatedUserSession = {
        isAnonymous: false,
        needsAuth: false,
        userId: result.userId,
        telegramId: ctx.from.id.toString(),
        pseudonym: ctx.from.username || undefined,
        activeCompanion: baseLoobCompanion
      };

      await showMainMenu(ctx, authenticatedUser);
    } else {
      await ctx.reply(
        "❌ Sorry, there was an error linking your account. Please try again or contact support.",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '🔄 Try Again', callback_data: 'link_with_code' }]
            ]
          }
        }
      );
    }
    return;
  }

  if (result.status === 'expired') {
    await ctx.reply(
      "❌ That code has expired. Send /link with a fresh code from the Loob web app (Settings → Connections → Link Telegram Account).",
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '🔄 Try Again', callback_data: 'link_with_code' }]
          ]
        }
      }
    );
    return;
  }

  await ctx.reply(
    "❌ Invalid or expired code. Please generate a new code in the Loob web app.",
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: '🔄 Try Again', callback_data: 'link_with_code' }]
        ]
      }
    }
  );
}

try {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is not set');
  }
  if (!process.env.NEXT_PUBLIC_APP_URL) {
    throw new Error('NEXT_PUBLIC_APP_URL is not set');
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
  if (process.env.NODE_ENV === 'development') {
    console.log('Telegram bot initialized');
  }

  // Handle /start command
  bot.command('start', async (ctx) => {
    console.log('Received /start command from:', ctx.from);
    try {
      const user = await getUserSession(ctx.from.id);
      
      // Check if this is an auth success callback
      const args = ctx.message.text.split(' ');
      if (args[1]?.startsWith('auth_')) {
        const authType = args[1].split('_')[1];
        
        if (authType === 'success') {
          await ctx.reply(
            "🎉 Your account has been successfully linked!\n\n" +
            "You now have full access to all features including:\n" +
            "• Your personal AI companion\n" +
            "• Resource management\n" +
            "• Cross-platform sync\n\n" +
            "What would you like to do?"
          );
          // Create authenticated session
          const authenticatedUser: AuthenticatedUserSession = {
            isAnonymous: false,
            needsAuth: false,
            userId: user.isAnonymous ? `tg_${ctx.from.id}` : user.userId,
            telegramId: ctx.from.id.toString(),
            pseudonym: ctx.from.username || undefined,
            activeCompanion: baseLoobCompanion
          };
          await showMainMenu(ctx, authenticatedUser);
          return;
        } else if (authType === 'code') {
          // Handle code-based authentication
          const code = args[2];
          if (code) {
            // Verify code and link account
            // ... implement code verification ...
            return;
          }
        }
      }
      
      // Show welcome message for new users
      if (user.needsAuth) {
        await ctx.reply(
          "👋 Welcome to Loob on Telegram!\n\n" +
          "I'm your AI assistant, ready to help you manage resources and more. " +
          "To get started and access all features, please link your Loob account."
        );
      }
      
      await showMainMenu(ctx, user);
      
      if (user.needsAuth) {
        await sendAuthPrompt(ctx, ctx.from.id);
      }
    } catch (error) {
      console.error('Error in /start command:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
    }
  });

  // Handle show_auth_options callback
  bot.action('show_auth_options', async (ctx) => {
    try {
      await sendAuthPrompt(ctx, ctx.from!.id);
    } catch (error) {
      console.error('Error showing auth options:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
    }
  });

  // Handle link_with_code callback
  bot.action('link_with_code', async (ctx) => {
    try {
      await ctx.reply(
        "To link your account with a code:\n\n" +
        "1. Open the Loob web app and sign in\n" +
        "2. Go to Settings → Connections\n" +
        "3. Click 'Link Telegram Account'\n" +
        "4. Copy the code shown\n" +
        "5. Send it here as /link CODE (or just the code)\n\n" +
        "The code expires 10 minutes after it is generated.",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '❌ Cancel', callback_data: 'cancel_link' }]
            ]
          }
        }
      );
    } catch (error) {
      console.error('Error in link_with_code:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
    }
  });

  // Handle cancel link
  bot.action('cancel_link', async (ctx) => {
    try {
      await ctx.reply("Account linking cancelled. You can try again later.");
      await showMainMenu(ctx, await getUserSession(ctx.from!.id));
    } catch (error) {
      console.error('Error cancelling link:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
    }
  });

  // Handle add_resource callback - strict auth check
  bot.action('add_resource', async (ctx) => {
    try {
      const user = await getUserSession(ctx.from!.id);
      
      if (user.needsAuth) {
        await sendAuthPrompt(ctx, ctx.from!.id);
        return;
      }

      // Start resource upload flow
      await ctx.reply(
        "Select the type of resource to add:",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '🏢 Location/Venue', callback_data: 'resource_type_location' }],
              [{ text: '🎨 Skill', callback_data: 'resource_type_talent' }],
              [{ text: '🎥 Gear/Equipment', callback_data: 'resource_type_gear' }],
              [{ text: '❌ Cancel', callback_data: 'cancel_resource' }]
            ]
          }
        }
      );
    } catch (error) {
      console.error('Error in add_resource action:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
    }
  });

  // Handle resource type selection - strict auth check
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
        `Enter the title for your ${type}:`,
        { 
          reply_markup: {
            force_reply: true,
            selective: true
          }
        }
      );
    } catch (error) {
      console.error('Error handling resource type selection:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
    }
  });

  // Handle cancel resource
  bot.action('cancel_resource', async (ctx) => {
    try {
      uploadStates.delete(ctx.from!.id);
      await ctx.reply("Resource addition cancelled.");
    } catch (error) {
      console.error('Error cancelling resource addition:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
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
      const contextGenerator = await buildDocContextGenerator(companion);
      const context = await generateDocContext(
        "Starting chat session",
        companion.contextPath || '/contexts/base',
        companion.id || 'base-loob',
        contextGenerator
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

  // /link <CODE> — redeem a code issued in the web app (Settings → Connections)
  bot.command('link', async (ctx) => {
    try {
      const code = ctx.message.text.split(/\s+/).slice(1).join('').trim();
      if (!code) {
        await ctx.reply(
          "Send your link code together with the command, like this:\n\n/link ABC123\n\n" +
          "You can get a code in the Loob web app under Settings → Connections → Link Telegram Account."
        );
        return;
      }
      await replyWithLinkResult(ctx, code);
    } catch (error) {
      console.error('Error handling /link command:', error);
      await ctx.reply("Sorry, I encountered an error. Please try again later.");
    }
  });

  // Handle text messages for chat
  bot.on(message('text'), async (ctx) => {
    try {
      // A bare 6-character code works too (legacy instructions asked for this)
      if (/^[A-Z0-9]{6}$/.test(ctx.message.text.trim())) {
        await replyWithLinkResult(ctx, ctx.message.text.trim());
        return;
      }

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

      const rawCompanion = !user.isAnonymous ? user.activeCompanion || baseLoobCompanion : baseLoobCompanion;
      const companion =
        getCompanionById(typeof rawCompanion === 'string' ? rawCompanion : rawCompanion?.id) ||
        baseLoobCompanion;
      
      // Generate context for the message
      const contextGenerator = await buildDocContextGenerator(companion);
      const context = await generateDocContext(
        ctx.message.text,
        companion.contextPath || '/contexts/base',
        companion.id || 'base-loob',
        contextGenerator
      );

      const messages = [
        { 
          role: "system", 
          content: generateSystemPrompt(companion) + (user.needsAuth ? 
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
  // The Telegram bot is optional. Without TELEGRAM_BOT_TOKEN the rest of the
  // app still builds and runs; these endpoints answer 503 instead of crashing.
  console.warn(
    'Telegram bot not initialized:',
    error instanceof Error ? error.message : error
  );
}

// Export the webhook handler
export async function POST(req: Request) {
  if (!webhookHandler) {
    return NextResponse.json(
      { ok: false, error: 'Telegram bot is not configured. Set TELEGRAM_BOT_TOKEN to enable it.' },
      { status: 503 }
    );
  }
  return webhookHandler(req);
}

// Export route handlers
export async function GET(req: Request) {
  if (!bot) {
    return NextResponse.json(
      { ok: false, error: 'Telegram bot is not configured. Set TELEGRAM_BOT_TOKEN to enable it.' },
      { status: 503 }
    );
  }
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