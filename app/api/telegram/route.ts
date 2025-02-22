import { NextResponse } from 'next/server';
import { Telegraf } from 'telegraf';
import { message } from 'telegraf/filters';
import { InlineKeyboardMarkup } from '@telegraf/types';
import { getCollection } from '../../../lib/astraDB';
import { createChatCompletionWithFallback } from '../chat/route';
import { auth } from '@clerk/nextjs/server';
import { baseLoobCompanion, defaultCompanions } from '../../../lib/companions';
import { ChatCompletionChunk } from 'openai/resources/chat';
import { Stream } from 'openai/streaming';
import { TelegramError } from 'telegraf';

interface TogetherResponse extends Response {
  body: ReadableStream;
}

type ChatResponse = Stream<ChatCompletionChunk> | TogetherResponse;

// Initialize bot with your token
let bot: Telegraf;

try {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is not set');
  }
  bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
  console.log('Telegram bot initialized');

  // Simple /start command
  bot.command('start', async (ctx) => {
    console.log('Received /start command from:', ctx.from);
    try {
      await ctx.reply(
        "Hello! This is a test message. If you see this, the bot is working correctly! 👋",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: 'Test Button', callback_data: 'test' }]
            ]
          }
        }
      );
      console.log('Successfully sent reply to /start command');
    } catch (error) {
      console.error('Error in /start command:', error);
      throw error;
    }
  });

  // Test button handler
  bot.action('test', async (ctx) => {
    console.log('Test button clicked by:', ctx.from);
    try {
      await ctx.reply('Button click received! 🎉');
      console.log('Successfully sent reply to button click');
    } catch (error) {
      console.error('Error in button handler:', error);
      throw error;
    }
  });

} catch (error) {
  console.error('Failed to initialize Telegram bot:', error);
  throw error;
}

// Type for Telegram reply markup
interface InlineKeyboardButton {
  text: string;
  url?: string;
  callback_data?: string;
}

interface ReplyMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

interface ReplyOptions {
  reply_markup?: ReplyMarkup;
}

// Session types
interface TelegramSession {
  step: string;
  data: any;
  messages: Array<{ role: string; content: string }>;
  activeCompanion: any;
}

// Helper to get user session from AstraDB
const getSession = async (userId: number): Promise<TelegramSession> => {
  const collection = await getCollection('messages');
  let session = await collection.findOne({
    telegramUserId: userId.toString(),
    type: 'telegram_session'
  });

  if (!session) {
    // Create new session
    const newSession: TelegramSession = {
      step: 'idle',
      data: {},
      messages: [],
      activeCompanion: baseLoobCompanion
    };

    await collection.insertOne({
      telegramUserId: userId.toString(),
      type: 'telegram_session',
      ...newSession,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    return newSession;
  }

  return {
    step: session.step,
    data: session.data,
    messages: session.messages,
    activeCompanion: session.activeCompanion
  };
};

// Helper to update user session
const updateSession = async (userId: number, sessionData: Partial<TelegramSession>) => {
  const collection = await getCollection('messages');
  await collection.updateOne(
    { 
      telegramUserId: userId.toString(),
      type: 'telegram_session'
    },
    { 
      $set: {
        ...sessionData,
        updatedAt: new Date().toISOString()
      }
    }
  );
};

// Add rate limiting middleware
const rateLimit = new Map();

bot.use(async (ctx, next) => {
  const userId = ctx.from?.id;
  if (!userId) return next();
  
  const now = Date.now();
  const userLimit = rateLimit.get(userId) || 0;
  
  if (now - userLimit < 1000) { // 1 second cooldown
    await ctx.reply('Please wait before sending another message');
    return;
  }
  
  rateLimit.set(userId, now);
  return next();
});

// Debug middleware
bot.use(async (ctx, next) => {
  const startTime = Date.now();
  console.log('\n--- Telegram Bot Debug Log ---');
  console.log('Update received:', JSON.stringify(ctx.update, null, 2));
  console.log('From user:', ctx.from);
  console.log('Chat:', ctx.chat);
  
  try {
    await next();
  } catch (error) {
    console.error('Error in bot middleware:', error);
    throw error;
  }
  
  console.log(`Response time: ${Date.now() - startTime}ms`);
  console.log('--- End Debug Log ---\n');
});

// Check if user is authenticated
const isUserAuthenticated = async (telegramUserId: number) => {
  const collection = await getCollection('usersandloobricates');
  const user = await collection.findOne({ telegramId: telegramUserId.toString() });
  return !!user;
};

// Get or create user session with context
const getOrCreateUserContext = async (telegramUserId: number) => {
  const collection = await getCollection('usersandloobricates');
  
  // Try to find existing user
  let user = await collection.findOne({ telegramId: telegramUserId.toString() });
  
  // If no user exists, create one with default settings
  if (!user) {
    const newUser = {
      telegramId: telegramUserId.toString(),
      createdAt: new Date().toISOString(),
      activeCompanion: baseLoobCompanion,
      discoveredCompanions: ['base-loob'],
      preferences: {
        language: 'en',
        notifications: true
      }
    };
    
    await collection.insertOne(newUser);
    user = newUser;
  }
  
  return user;
};

// Setup bot commands and handlers
bot.command('start', async (ctx) => {
  const session = await getSession(ctx.from.id);
  session.step = 'idle';
  
  // Check if we've met this user before
  const collection = await getCollection('messages');
  const hasMetBefore = await collection.findOne({
    telegramUserId: ctx.from.id.toString(),
    type: 'telegram_session'
  });
  
  if (hasMetBefore) {
    await ctx.reply(
      "Hey! I've moved to a new home! 🏠\n\n" +
      "To continue chatting with your companion and access your resources, " +
      "please link your account again. Once linked, you'll have full access to:\n\n" +
      "• Your companions and their unique abilities\n" +
      "• Your saved resources in the Loobrary\n" +
      "• Personalized recommendations\n\n" +
      "Or we can just chat if you'd like to learn more about Loob!",
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '🔗 Link Account', url: `${process.env.NEXT_PUBLIC_APP_URL}/telegram-login` }],
            [{ text: '💬 Chat with Loob', callback_data: 'chat' }]
          ]
        }
      }
    );
  } else {
    await ctx.reply(
      "Hey! I'm Loob 👋\n\n" +
      "I can tell you all about the Loob platform and how it helps connect people with resources.\n\n" +
      "You can chat with me right away, or if you'd like to access the full features " +
      "(like adding resources or using specialized companions), you can link your account!",
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '🔗 Link Account', url: `${process.env.NEXT_PUBLIC_APP_URL}/telegram-login` }],
            [{ text: '💬 Chat with Loob', callback_data: 'chat' }]
          ]
        }
      }
    );
  }
});

// Handle chat button
bot.action('chat', async (ctx) => {
  const session = await getSession(ctx.from!.id);
  await updateSession(ctx.from!.id, {
    step: 'chatting',
    activeCompanion: baseLoobCompanion
  });
  
  await ctx.reply(
    "I'm all ears! What would you like to know about Loob?\n\n" +
    "I can tell you about:\n" +
    "• How Loob helps connect people with resources\n" +
    "• The different types of companions available\n" +
    "• Features and capabilities of the platform",
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: '🔗 Link Account', url: `${process.env.NEXT_PUBLIC_APP_URL}/telegram-login` }]
        ]
      }
    }
  );
  await ctx.answerCbQuery();
});

// Handle text messages for chat
bot.on(message('text'), async (ctx) => {
  const session = await getSession(ctx.from.id);
  const text = ctx.message.text;

  // Always allow chat with base Loob
  if (session.step === 'chatting' || !session.step) {
    try {
      // Show typing indicator
      await ctx.sendChatAction('typing');

      // Add user message to session history
      const updatedMessages = [
        ...session.messages,
        { role: 'user', content: text }
      ].slice(-10); // Keep last 10 messages

      await updateSession(ctx.from.id, {
        messages: updatedMessages
      });

      // Add base Loob context to the messages
      const messagesWithContext = [
        {
          role: 'system',
          content: baseLoobCompanion.systemPrompt
        },
        ...updatedMessages
      ];

      // Get chat completion
      const { type, response } = await createChatCompletionWithFallback(
        messagesWithContext,
        baseLoobCompanion.systemPrompt
      ) as { type: 'openai' | 'together', response: ChatResponse };

      let assistantResponse = '';
      
      if (type === 'openai') {
        // Handle OpenAI response
        try {
          const stream = response as Stream<ChatCompletionChunk>;
          for await (const chunk of stream) {
            if (chunk.choices[0]?.delta?.content) {
              assistantResponse += chunk.choices[0].delta.content;
            }
          }
        } catch (error) {
          console.error('Error processing OpenAI stream:', error);
          throw error;
        }
      } else {
        // Handle Together.ai response
        try {
          const togetherResponse = response as TogetherResponse;
          const reader = togetherResponse.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            
            for (const line of lines) {
              if (line.startsWith('data: ')) {
                const data = line.slice(6);
                if (data === '[DONE]') continue;
                try {
                  const json = JSON.parse(data);
                  if (json.choices?.[0]?.delta?.content) {
                    assistantResponse += json.choices[0].delta.content;
                  }
                } catch (e) {
                  console.error('Error parsing Together.ai chunk:', e);
                }
              }
            }
          }
        } catch (error) {
          console.error('Error processing Together.ai stream:', error);
          throw error;
        }
      }

      // Add assistant response to session history
      await updateSession(ctx.from.id, {
        messages: [
          ...updatedMessages,
          { role: 'assistant', content: assistantResponse }
        ]
      });

      // Split response into chunks if it's too long (Telegram has a 4096 character limit)
      const MAX_MESSAGE_LENGTH = 4000;
      const chunks: string[] = [];
      let currentChunk = '';

      // Split by sentences or newlines to maintain context
      const sentences = assistantResponse.split(/(?<=[.!?])\s+/);
      for (const sentence of sentences) {
        if ((currentChunk + sentence).length > MAX_MESSAGE_LENGTH) {
          chunks.push(currentChunk);
          currentChunk = sentence;
        } else {
          currentChunk += (currentChunk ? ' ' : '') + sentence;
        }
      }
      if (currentChunk) {
        chunks.push(currentChunk);
      }

      // Send each chunk
      for (let i = 0; i < chunks.length; i++) {
        const isLastChunk = i === chunks.length - 1;
        const replyMarkup: InlineKeyboardMarkup | undefined = isLastChunk ? {
          inline_keyboard: [
            [{ text: '🔗 Link Account', url: `${process.env.NEXT_PUBLIC_APP_URL}/telegram-login` }]
          ]
        } : undefined;
        
        await ctx.reply(chunks[i], { reply_markup: replyMarkup });
      }

    } catch (error) {
      console.error('Chat error:', error);
      await ctx.reply(
        'Sorry, I encountered an error while processing your message. Please try again.',
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '🔄 Try Again', callback_data: 'chat' }]
            ]
          }
        }
      );
    }
    return;
  }

  // Handle other steps (require auth)
  if (!await isUserAuthenticated(ctx.from.id)) {
    await ctx.reply(
      'You need to link your Loob account first.\n\n' +
      'Click the button below to link your account:',
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '🔐 Link Account', url: `${process.env.NEXT_PUBLIC_APP_URL}/telegram-login` }]
          ]
        }
      }
    );
    return;
  }

  // Handle text messages for resource addition
  switch (session.step) {
    case 'awaiting_title':
      session.data.title = text;
      session.step = 'awaiting_category';
      await ctx.reply(
        '🏷️ Great! Now, what category does this resource belong to?\n\n' +
        '• 🏢 Venue - Studios, rehearsal spaces, performance venues\n' +
        '• 🎸 Gear - Instruments, equipment, tech\n' +
        '• 👤 Talent - Musicians, producers, engineers',
        {
          reply_markup: {
            inline_keyboard: [
              [
                { text: '🏢 Venue', callback_data: 'category_venue' },
                { text: '🎸 Gear', callback_data: 'category_gear' },
                { text: '👤 Talent', callback_data: 'category_talent' }
              ],
              [{ text: '❌ Cancel', callback_data: 'cancel_submission' }]
            ]
          }
        }
      );
      break;

    case 'awaiting_description':
      session.data.description = text;
      session.step = 'awaiting_images';
      await ctx.reply(
        '📸 Perfect! Now you can add some photos (up to 5).\n\n' +
        'Photos help others understand your resource better. For example:\n' +
        '• Venues: Show different angles, equipment, facilities\n' +
        '• Gear: Show the item\'s condition, any unique features\n' +
        '• Talent: Professional headshots, performance photos\n\n' +
        'Send your photos one by one, or click "Submit" if you don\'t have any.',
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '✅ Submit without Photos', callback_data: 'submit_resource' }],
              [{ text: '❌ Cancel', callback_data: 'cancel_submission' }]
            ]
          }
        }
      );
      break;

    default:
      await ctx.reply(
        'Not sure what to do. Try using the menu:',
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '📝 Add Resource', callback_data: 'add_resource' }],
              [{ text: '💬 Chat', callback_data: 'chat' }],
              [{ text: '🔄 Start Over', callback_data: 'start' }]
            ]
          }
        }
      );
  }
});

// Handle photo uploads with improved feedback
bot.on(message('photo'), async (ctx) => {
  const session = await getSession(ctx.from.id);
  
  if (session.step !== 'awaiting_images') {
    await ctx.reply(
      'I can only accept photos when you\'re adding a resource.\n\n' +
      'Want to add a resource now?',
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '📝 Add Resource', callback_data: 'add_resource' }]
          ]
        }
      }
    );
    return;
  }

  if (!session.data.images) {
    session.data.images = [];
  }

  if (session.data.images.length >= 5) {
    await ctx.reply(
      '🛑 You\'ve already added the maximum of 5 photos.\n\n' +
      'Ready to submit your resource?',
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '✅ Submit Resource', callback_data: 'submit_resource' }],
            [{ text: '❌ Cancel', callback_data: 'cancel_submission' }]
          ]
        }
      }
    );
    return;
  }

  // Get the largest photo size
  const photo = ctx.message.photo[ctx.message.photo.length - 1];
  const file = await ctx.telegram.getFile(photo.file_id);
  const imageUrl = `https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${file.file_path}`;
  
  session.data.images.push(imageUrl);
  
  const remainingPhotos = 5 - session.data.images.length;
  
  await ctx.reply(
    `✅ Photo ${session.data.images.length} added!\n\n` +
    `You can add ${remainingPhotos} more photo${remainingPhotos === 1 ? '' : 's'}.\n\n` +
    'Send another photo or click "Submit" when you\'re ready.',
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: '✅ Submit Resource', callback_data: 'submit_resource' }],
          [{ text: '❌ Cancel', callback_data: 'cancel_submission' }]
        ]
      }
    }
  );
});

// Handle category selection
bot.action(/category_(.+)/, async (ctx) => {
  const session = await getSession(ctx.from!.id);
  const category = ctx.match[1];
  
  session.data.category = category;
  session.step = 'awaiting_description';
  
  await ctx.reply('Please provide a description of your resource.');
  await ctx.answerCbQuery();
});

// Handle submission
bot.action('submit_resource', async (ctx) => {
  const session = await getSession(ctx.from!.id);
  
  if (!session.data.title || !session.data.category || !session.data.description) {
    await ctx.reply('Please provide all required information first.');
    await ctx.answerCbQuery();
    return;
  }

  try {
    await ctx.reply('Processing your submission... This may take a moment.');

    // Submit to Loob API
    const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/resources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...session.data,
        telegramUserId: ctx.from!.id,
        createdAt: new Date().toISOString()
      })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to submit resource');
    }

    let successMessage = '✅ Your resource has been added to the Loob Library!';
    
    // Add warning about failed uploads if any
    if (result.warnings) {
      successMessage += `\n\n⚠️ Note: ${result.warnings.message}`;
      if (result.warnings.failedUploads?.length > 0) {
        successMessage += `\n${result.warnings.failedUploads.length} image(s) failed to upload.`;
      }
    }

    successMessage += '\n\nWant to add another resource?';

    await ctx.reply(
      successMessage,
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '📝 Add Another Resource', callback_data: 'add_resource' }],
            [{ text: '🔄 Start Over', callback_data: 'start' }]
          ]
        }
      }
    );

    // Clear session
    session.step = 'idle';
    session.data = {};

  } catch (error) {
    console.error('Error submitting resource:', error);
    
    let errorMessage = '❌ Something went wrong.';
    if (error instanceof Error) {
      errorMessage += `\n\nError: ${error.message}`;
    }
    errorMessage += '\n\nWould you like to try again?';

    await ctx.reply(
      errorMessage,
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '🔄 Try Again', callback_data: 'add_resource' }],
            [{ text: '❌ Cancel', callback_data: 'start' }]
          ]
        }
      }
    );
  }
  
  await ctx.answerCbQuery();
});

// Handle cancellation
bot.action('cancel_submission', async (ctx) => {
  const session = await getSession(ctx.from!.id);
  session.step = 'idle';
  session.data = {};
  
  await ctx.reply(
    'Submission cancelled. Want to try again?',
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: '📝 Add a Resource', callback_data: 'add_resource' }]
        ]
      }
    }
  );
  await ctx.answerCbQuery();
});

// Export route handlers
export async function POST(req: Request) {
  console.log('\n=== Telegram Webhook Debug ===');
  console.log('Received webhook request at:', new Date().toISOString());
  
  try {
    // Log request headers
    const headers = Object.fromEntries(req.headers.entries());
    console.log('Request headers:', headers);

    // Parse and log the body
    const body = await req.json();
    console.log('Webhook body:', JSON.stringify(body, null, 2));

    if (!bot) {
      throw new Error('Telegram bot not initialized');
    }

    // Handle the update
    console.log('Processing update...');
    try {
      await bot.handleUpdate(body);
      console.log('Update processed successfully');
    } catch (error) {
      console.error('Error handling update:', error);
      throw error;
    }
    
    return NextResponse.json({ 
      ok: true,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Telegram webhook error:', error);
    console.error('Stack trace:', error.stack);
    
    return NextResponse.json({ 
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date().toISOString(),
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    }, { 
      status: 500 
    });
  } finally {
    console.log('=== End Webhook Debug ===\n');
  }
}

// Add a test endpoint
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