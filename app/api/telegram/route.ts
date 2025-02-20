import { NextResponse } from 'next/server';
import { Telegraf } from 'telegraf';
import { message } from 'telegraf/filters';
import { getCollection } from '../../../lib/astraDB';
import { createChatCompletionWithFallback } from '../chat/route';
import { auth } from '@clerk/nextjs';
import { baseLoobCompanion, defaultCompanions } from '../../../lib/companions';

// Initialize bot with your token
let bot: Telegraf;

try {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is not set');
  }
  bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
  console.log('Telegram bot initialized');
} catch (error) {
  console.error('Failed to initialize Telegram bot:', error);
  throw error;
}

// Session types
export interface TelegramSession {
  step: string;
  data: {
    loginToken?: string;
    title?: string;
    category?: string;
    description?: string;
    images?: string[];
    [key: string]: any;
  };
  userId?: string;
  activeCompanion?: any;
  messages: any[];
}

// Session storage (in-memory for now, can be moved to Redis/DB later)
export const sessions: Record<number, TelegramSession> = {};

// Helper to get user session
const getSession = (userId: number) => {
  if (!sessions[userId]) {
    sessions[userId] = { 
      step: 'idle', 
      data: {},
      messages: [],
      activeCompanion: baseLoobCompanion
    };
  }
  return sessions[userId];
};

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

// Get user's active companion
const getUserCompanion = async (telegramUserId: number) => {
  const collection = await getCollection('usersandloobricates');
  const user = await collection.findOne({ telegramId: telegramUserId.toString() });
  return user?.activeCompanion || baseLoobCompanion;
};

// Setup bot commands and handlers
bot.command('start', async (ctx) => {
  const session = getSession(ctx.from.id);
  session.step = 'idle';
  
  // Check if user is already linked
  const collection = await getCollection('usersandloobricates');
  const existingUser = await collection.findOne({ 
    telegramId: ctx.from.id.toString() 
  });
  
  if (existingUser) {
    // User is already linked
    await ctx.reply(
      `Welcome back ${existingUser.pseudonym}! What would you like to do?`,
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '📝 Add Resource', callback_data: 'add_resource' }],
            [{ text: '🔍 View My Resources', callback_data: 'view_resources' }],
            [{ text: '💬 Chat', callback_data: 'chat' }],
            [{ text: '❌ Unlink Account', callback_data: 'unlink_account' }]
          ]
        }
      }
    );
  } else {
    // User is not linked - offer anonymous chat
    await ctx.reply(
      'Welcome to Loob on Telegram! 👋\n\n' +
      'You can start chatting with our base companion right away.\n' +
      'To access all features like adding resources or using custom companions, you\'ll need to link your Loob account.',
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '💬 Start Chatting', callback_data: 'chat' }],
            [{ text: '🔐 Link Loob Account', url: `${process.env.NEXT_PUBLIC_APP_URL}/telegram-login` }]
          ]
        }
      }
    );
  }
});

// Add unlink account handler
bot.action('unlink_account', async (ctx) => {
  try {
    const collection = await getCollection('usersandloobricates');
    await collection.updateOne(
      { telegramId: ctx.from!.id.toString() },
      { $unset: { telegramId: "" } }
    );

    await ctx.reply(
      'Your account has been unlinked. To use the bot again, you\'ll need to link your account.\n\n' +
      'Send /start to begin.'
    );
  } catch (error) {
    console.error('Error unlinking account:', error);
    await ctx.reply('Failed to unlink account. Please try again.');
  }
  await ctx.answerCbQuery();
});

// Handle login button
bot.action('login', async (ctx) => {
  const session = getSession(ctx.from!.id);
  session.step = 'awaiting_login';
  
  // Generate a unique login token
  const loginToken = Math.random().toString(36).substring(7);
  session.data.loginToken = loginToken;
  
  await ctx.reply(
    'To link your Loob account:\n\n' +
    `1. Visit this link: ${process.env.NEXT_PUBLIC_APP_URL}/telegram-auth?token=${loginToken}\n` +
    '2. Log in with your Loob account\n' +
    '3. Your Telegram account will be automatically linked\n\n' +
    'I\'ll let you know once the linking is complete!'
  );
  await ctx.answerCbQuery();
});

// Handle chat button
bot.action('chat', async (ctx) => {
  const session = getSession(ctx.from!.id);
  
  // Check if user is authenticated
  const isAuth = await isUserAuthenticated(ctx.from!.id);
  
  if (isAuth) {
    // Get user's active companion from database
    const collection = await getCollection('usersandloobricates');
    const user = await collection.findOne({ telegramId: ctx.from!.id.toString() });
    session.activeCompanion = user?.activeCompanion || baseLoobCompanion;
  } else {
    // Use base companion for anonymous users
    session.activeCompanion = baseLoobCompanion;
  }
  
  session.step = 'chatting';
  
  const buttons = isAuth ? [
    [{ text: '🔄 Change Companion', callback_data: 'change_companion' }],
    [{ text: '📝 Add Resource', callback_data: 'add_resource' }]
  ] : [
    [{ text: '🔐 Link Account', url: `${process.env.NEXT_PUBLIC_APP_URL}/telegram-login` }],
    [{ text: '📝 Add Resource', callback_data: 'add_resource' }]
  ];

  await ctx.reply(
    `Hi! I'm ${session.activeCompanion.name}. ${session.activeCompanion.description}\n\n` +
    'How can I help you today?\n\n' +
    'You can:\n' +
    '• Chat with me about anything\n' +
    (isAuth ? '• Ask me to help add resources to the Loobrary\n' : '• Link your account to add resources\n') +
    '• Get recommendations from the Loobrary',
    {
      reply_markup: {
        inline_keyboard: buttons
      }
    }
  );
  await ctx.answerCbQuery();
});

// Handle change companion button
bot.action('change_companion', async (ctx) => {
  const session = getSession(ctx.from!.id);
  
  if (!await isUserAuthenticated(ctx.from!.id)) {
    await ctx.reply('Please log in first to change companions.');
    await ctx.answerCbQuery();
    return;
  }
  
  // Get user's discovered companions
  const collection = await getCollection('users');
  const user = await collection.findOne({ id: session.userId });
  const discoveredCompanions = user?.discoveredCompanions || [];
  
  // Filter available companions
  const availableCompanions = [
    baseLoobCompanion,
    ...defaultCompanions.filter(c => discoveredCompanions.includes(c.id))
  ];
  
  const companionButtons = availableCompanions.map(companion => [{
    text: `${companion.icon} ${companion.name}`,
    callback_data: `select_companion:${companion.id}`
  }]);
  
  await ctx.reply(
    'Choose your companion:',
    {
      reply_markup: {
        inline_keyboard: [
          ...companionButtons,
          [{ text: '🔄 Back', callback_data: 'start' }]
        ]
      }
    }
  );
  await ctx.answerCbQuery();
});

// Handle add resource button
bot.action('add_resource', async (ctx) => {
  const session = getSession(ctx.from!.id);
  
  if (!await isUserAuthenticated(ctx.from!.id)) {
    await ctx.reply('Please log in first to add resources.');
    await ctx.answerCbQuery();
    return;
  }
  
  session.step = 'awaiting_title';
  session.data = {}; // Reset data
  
  await ctx.reply(
    '📝 Let\'s add a resource to the Loobrary!\n\n' +
    'I\'ll guide you through the process. You can cancel anytime by clicking "Cancel".\n\n' +
    'First, what\'s the name/title of your resource?\n\n' +
    'For example:\n' +
    '• "The Basement Studio"\n' +
    '• "Fender Stratocaster 2020"\n' +
    '• "John Smith - Session Drummer"',
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: '❌ Cancel', callback_data: 'cancel_submission' }]
        ]
      }
    }
  );
  await ctx.answerCbQuery();
});

// Handle text messages for chat
bot.on(message('text'), async (ctx) => {
  const session = getSession(ctx.from.id);
  const text = ctx.message.text;
  const isAuth = await isUserAuthenticated(ctx.from.id);

  // If trying to add resource without auth
  if (session.step === 'awaiting_title' && !isAuth) {
    await ctx.reply(
      'You need to link your Loob account to add resources.\n\n' +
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

  // Allow chat for everyone
  if (session.step === 'chatting') {
    try {
      // Add user message to session history
      session.messages.push({
        role: 'user',
        content: text
      });

      // If messages exceed 10, keep only the last 10
      if (session.messages.length > 10) {
        session.messages = session.messages.slice(-10);
      }

      // Add companion context to the messages
      const messagesWithContext = [
        {
          role: 'system',
          content: `You are ${session.activeCompanion.name}. ${session.activeCompanion.description}\n\n` +
                   'You can help users by:\n' +
                   '1. Having natural conversations about their interests\n' +
                   '2. Making recommendations from the Loobrary\n' +
                   (isAuth ? '3. Helping them add resources (suggest "📝 Add Resource" button)\n' : '3. Suggesting they link their account to add resources\n') +
                   '4. Answering questions about Loob features'
        },
        ...session.messages
      ];

      // Get chat completion
      const { response } = await createChatCompletionWithFallback(
        messagesWithContext,
        session.activeCompanion.systemPrompt
      );

      let assistantResponse = '';
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        assistantResponse += decoder.decode(value);
      }

      // Add assistant response to session history
      session.messages.push({
        role: 'assistant',
        content: assistantResponse
      });

      // Send response with appropriate buttons
      const buttons = isAuth ? [
        [{ text: '📝 Add Resource', callback_data: 'add_resource' }],
        [{ text: '🔄 Change Companion', callback_data: 'change_companion' }]
      ] : [
        [{ text: '🔐 Link Account', url: `${process.env.NEXT_PUBLIC_APP_URL}/telegram-login` }]
      ];

      await ctx.reply(
        assistantResponse,
        {
          reply_markup: {
            inline_keyboard: buttons
          }
        }
      );

    } catch (error) {
      console.error('Chat error:', error);
      await ctx.reply('Sorry, I encountered an error. Please try again.');
    }
    return;
  }

  // Handle other steps (require auth)
  if (!isAuth) {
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
  const session = getSession(ctx.from.id);
  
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
  const session = getSession(ctx.from!.id);
  const category = ctx.match[1];
  
  session.data.category = category;
  session.step = 'awaiting_description';
  
  await ctx.reply('Please provide a description of your resource.');
  await ctx.answerCbQuery();
});

// Handle submission
bot.action('submit_resource', async (ctx) => {
  const session = getSession(ctx.from!.id);
  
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
  const session = getSession(ctx.from!.id);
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

    // Log bot status
    console.log('Bot info:', await bot.telegram.getMe());
    console.log('Webhook info:', await bot.telegram.getWebhookInfo());

    // Handle the update
    console.log('Processing update...');
    await bot.handleUpdate(body);
    console.log('Update processed successfully');
    
    return NextResponse.json({ 
      ok: true,
      timestamp: new Date().toISOString(),
      bot_username: (await bot.telegram.getMe()).username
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