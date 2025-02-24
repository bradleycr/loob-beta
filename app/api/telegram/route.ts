import { NextResponse } from 'next/server';
import { Telegraf } from 'telegraf';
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

  // Simple /start command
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
          "Sweet, your account is all linked up. Now we can really vibe together.\n\n" +
          "I'm your personal companion in this space - think of me as your guide to all things Loob.\n\n" +
          "What's on your mind?",
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '💭 Let\'s Chat', callback_data: 'chat' }],
                [{ text: '🌐 Visit Loob', url: `${appUrl}` }],
                [{ text: '➕ Add Resource', callback_data: 'add_resource' }]
              ]
            }
          }
        );
        return;
      }
      
      // Regular start command
      if (user.isAnonymous) {
        await ctx.reply(
          "👋 Yo! I'm Loob\n\n" +
          "To really unlock what I can do, you'll need to link your account.\n" +
          "Once you do, we can properly vibe together and I can help you discover some cool stuff.\n\n" +
          "What's the move?",
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '🔗 Link Account', url: `${appUrl}/telegram-login` }],
                [{ text: '🌐 Visit Loob', url: appUrl }]
              ]
            }
          }
        );
      } else {
        const companion = user.activeCompanion || baseLoobCompanion;
        await ctx.reply(
          `Hey ${user.telegramUsername || 'friend'}! ${companion.name} here 👋\n\n` +
          "Good to see you in the Telegram space!\n" +
          "I'm here to help you explore and discover cool stuff.\n\n" +
          "What's on your mind?",
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '💭 Let\'s Chat', callback_data: 'chat' }],
                [{ text: '🌐 Visit Loob', url: appUrl }],
                [{ text: '➕ Add Resource', callback_data: 'add_resource' }]
              ]
            }
          }
        );
      }
      console.log('Successfully sent reply to /start command');
    } catch (error) {
      console.error('Error in /start command:', error);
      throw error;
    }
  });

  // Add resource command
  bot.command('add', async (ctx) => {
    const user = await getUserSession(ctx.from.id);
    
    if (user.isAnonymous) {
      await ctx.reply(
        "⚠️ You need to link your account first to add resources.\n\n" +
        "Click below to get started!",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '🔗 Link Account', url: `${appUrl}/telegram-login` }]
            ]
          }
        }
      );
      return;
    }

    await ctx.reply(
      "What type of resource would you like to add?",
      {
        reply_markup: {
          inline_keyboard: [
            [
              { text: '📍 Location', callback_data: 'add_location' },
              { text: '👤 Talent', callback_data: 'add_talent' },
              { text: '🛠 Gear', callback_data: 'add_gear' }
            ]
          ]
        }
      }
    );
  });

  // Handle resource type selection
  ['location', 'talent', 'gear'].forEach(type => {
    bot.action(`add_${type}`, async (ctx) => {
      const userId = ctx.from!.id;
      uploadStates.set(userId, {
        type: type.charAt(0).toUpperCase() + type.slice(1) as 'Location' | 'Talent' | 'Gear',
        step: 'title',
        data: {}
      });
      
      await ctx.reply(
        `Great! Let's add a new ${type}.\n\n` +
        "First, what's the title?"
      );
    });
  });

  // Handle text messages for resource creation
  bot.on('text', async (ctx) => {
    const userId = ctx.from.id;
    const state = uploadStates.get(userId);
    
    if (!state) return;

    const text = ctx.message.text;
    
    switch (state.step) {
      case 'title':
        state.data.title = text;
        state.step = 'description';
        await ctx.reply("Great! Now add a description.");
        break;
        
      case 'description':
        state.data.description = text;
        state.step = 'photos';
        await ctx.reply(
          "Perfect! Now you can add some photos (up to 5).\n" +
          "Send them one by one, or click 'Skip' to continue without photos.",
          {
            reply_markup: {
              inline_keyboard: [[{ text: 'Skip', callback_data: 'skip_photos' }]]
            }
          }
        );
        break;
        
      case 'tags':
        state.data.tags = text.split(',').map(tag => tag.trim());
        state.step = 'location';
        if (state.type === 'Location') {
          await ctx.reply(
            "Now, please share the location.\n" +
            "You can either:\n" +
            "1. Share a location directly\n" +
            "2. Type the address"
          );
        } else {
          state.step = 'loobricate';
          // Show available Loobricates
          const user = await getUserSession(userId);
          const loobricates = user.connectedLoobricates || [];
          
          if (loobricates.length === 0) {
            await ctx.reply(
              "⚠️ You need to be connected to at least one Loobricate to add resources.\n" +
              "Visit the website to join or create a Loobricate!",
              {
                reply_markup: {
                  inline_keyboard: [[{ text: '🌐 Visit Loob', url: appUrl }]]
                }
              }
            );
            uploadStates.delete(userId);
            return;
          }
          
          await ctx.reply(
            "Select the Loobricate to add this to:",
            {
              reply_markup: {
                inline_keyboard: loobricates.map(l => ([
                  { text: l.name, callback_data: `loobricate_${l.id}` }
                ]))
              }
            }
          );
        }
        break;
        
      case 'location':
        // Handle manual address input
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(text)}&limit=1`,
            {
              headers: {
                'Accept-Language': 'de',
                'User-Agent': 'Loob App (contact@loob.com)'
              }
            }
          );
          
          if (response.ok) {
            const data = await response.json();
            if (data && data[0]) {
              state.data.location = {
                address: text,
                latitude: parseFloat(data[0].lat),
                longitude: parseFloat(data[0].lon)
              };
              state.step = 'loobricate';
              
              // Show available Loobricates
              const user = await getUserSession(userId);
              const loobricates = user.connectedLoobricates || [];
              
              await ctx.reply(
                "Select the Loobricate to add this to:",
                {
                  reply_markup: {
                    inline_keyboard: loobricates.map(l => ([
                      { text: l.name, callback_data: `loobricate_${l.id}` }
                    ]))
                  }
                }
              );
            } else {
              await ctx.reply(
                "⚠️ Couldn't find that address. Please try again with a more specific address."
              );
            }
          }
        } catch (error) {
          console.error('Error geocoding address:', error);
          await ctx.reply(
            "⚠️ There was an error processing the address. Please try again."
          );
        }
        break;
    }
    
    uploadStates.set(userId, state);
  });

  // Handle photo uploads
  bot.on('photo', async (ctx) => {
    const userId = ctx.from.id;
    const state = uploadStates.get(userId);
    
    if (!state || state.step !== 'photos') return;
    
    if (!state.data.photos) {
      state.data.photos = [];
    }
    
    if (state.data.photos.length >= 5) {
      await ctx.reply("You've already added the maximum of 5 photos.");
      return;
    }
    
    try {
      const photo = ctx.message.photo[ctx.message.photo.length - 1];
      const fileUrl = await handleFileUpload(userId, photo.file_id);
      state.data.photos.push(fileUrl);
      
      const remainingPhotos = 5 - state.data.photos.length;
      await ctx.reply(
        `Photo added! ${remainingPhotos > 0 ? `You can add ${remainingPhotos} more photos, or click 'Done' to continue.` : "That's all the photos you can add! Let's continue."}`,
        {
          reply_markup: {
            inline_keyboard: [[{ text: 'Done', callback_data: 'photos_done' }]]
          }
        }
      );
      
      if (remainingPhotos === 0) {
        state.step = 'tags';
        await ctx.reply(
          "Now, add some tags to help people find your resource.\n" +
          "Separate them with commas, like: music, rehearsal, central"
        );
      }
      
      uploadStates.set(userId, state);
    } catch (error) {
      console.error('Error handling photo upload:', error);
      await ctx.reply("⚠️ There was an error uploading the photo. Please try again.");
    }
  });

  // Handle location sharing
  bot.on('location', async (ctx) => {
    const userId = ctx.from.id;
    const state = uploadStates.get(userId);
    
    if (!state || state.step !== 'location') return;
    
    const { latitude, longitude } = ctx.message.location;
    
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
        {
          headers: {
            'Accept-Language': 'de',
            'User-Agent': 'Loob App (contact@loob.com)'
          }
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        state.data.location = {
          address: data.display_name,
          latitude,
          longitude
        };
        state.step = 'loobricate';
        
        // Show available Loobricates
        const user = await getUserSession(userId);
        const loobricates = user.connectedLoobricates || [];
        
        await ctx.reply(
          "Select the Loobricate to add this to:",
          {
            reply_markup: {
              inline_keyboard: loobricates.map(l => ([
                { text: l.name, callback_data: `loobricate_${l.id}` }
              ]))
            }
          }
        );
        
        uploadStates.set(userId, state);
      }
    } catch (error) {
      console.error('Error reverse geocoding:', error);
      await ctx.reply("⚠️ There was an error processing the location. Please try again.");
    }
  });

  // Handle button callbacks
  bot.action('skip_photos', async (ctx) => {
    const userId = ctx.from!.id;
    const state = uploadStates.get(userId);
    
    if (!state) return;
    
    state.step = 'tags';
    uploadStates.set(userId, state);
    
    await ctx.reply(
      "Now, add some tags to help people find your resource.\n" +
      "Separate them with commas, like: music, rehearsal, central"
    );
  });

  bot.action('photos_done', async (ctx) => {
    const userId = ctx.from!.id;
    const state = uploadStates.get(userId);
    
    if (!state) return;
    
    state.step = 'tags';
    uploadStates.set(userId, state);
    
    await ctx.reply(
      "Now, add some tags to help people find your resource.\n" +
      "Separate them with commas, like: music, rehearsal, central"
    );
  });

  // Handle Loobricate selection
  bot.action(/loobricate_(.+)/, async (ctx) => {
    const userId = ctx.from!.id;
    const state = uploadStates.get(userId);
    
    if (!state) return;
    
    const loobricateId = ctx.match[1];
    state.data.loobricateId = loobricateId;
    
    try {
      await createResourceFromTelegram(userId.toString(), {
        type: state.type,
        title: state.data.title,
        description: state.data.description,
        photos: state.data.photos || [],
        tags: state.data.tags,
        loobricateId: state.data.loobricateId,
        location: state.data.location
      });
      
      await ctx.reply(
        "🎉 Resource added successfully!\n\n" +
        "What would you like to do next?",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '➕ Add Another Resource', callback_data: 'add_resource' }],
              [{ text: '🌐 Visit Loob', url: appUrl }]
            ]
          }
        }
      );
      
      uploadStates.delete(userId);
    } catch (error) {
      console.error('Error creating resource:', error);
      await ctx.reply(
        "⚠️ There was an error adding your resource. Please try again later."
      );
    }
  });

  // Create webhook handler
  webhookHandler = async (req: Request) => {
    try {
      const body = await req.json();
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