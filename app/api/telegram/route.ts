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

// Helper to get or create user session
const getUserSession = async (telegramId: number) => {
  const collection = await getCollection('usersandloobricates');
  let user = await collection.findOne({ telegramId: telegramId.toString() });

  if (!user) {
    // Create new user with base Loob companion
    user = {
      telegramId: telegramId.toString(),
      createdAt: new Date().toISOString(),
      activeCompanion: baseLoobCompanion,
      discoveredCompanions: ['base-loob'],
      messages: [],
      isAnonymous: true
    };
    await collection.insertOne(user);
  }

  return user;
};

// Helper to update user session
const updateUserSession = async (telegramId: number, update: any) => {
  const collection = await getCollection('usersandloobricates');
  await collection.updateOne(
    { telegramId: telegramId.toString() },
    { $set: { ...update, updatedAt: new Date().toISOString() } }
  );
};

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
                [{ text: '🌐 Visit Loob', url: `${appUrl}` }]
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
                [{ text: '🌐 Visit Loob', url: appUrl }]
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

  // Chat button handler
  bot.action('chat', async (ctx) => {
    try {
      const user = await getUserSession(ctx.from!.id);
      const companion = user.activeCompanion || baseLoobCompanion;

      if (user.isAnonymous) {
        await ctx.reply(
          "To get the full experience and chat with your personal companion, you'll need to link your account first.\n\n" +
          "But no pressure - what do you want to do?",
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
        await ctx.reply(
          `${companion.name} here! Let's dive in...\n\n` +
          "I can help you:\n" +
          "• Find resources that match your vibe\n" +
          "• Connect with like-minded people\n" +
          "• Discover new opportunities\n" +
          "• Navigate the Loob ecosystem\n\n" +
          "What interests you?",
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '🌐 Visit Loob', url: appUrl }]
              ]
            }
          }
        );
      }
      await ctx.answerCbQuery();
    } catch (error) {
      console.error('Error in chat button handler:', error);
      throw error;
    }
  });

  // Handle text messages
  bot.on(message('text'), async (ctx) => {
    try {
      // Show typing indicator
      await ctx.sendChatAction('typing');

      // Get user session and active companion
      const user = await getUserSession(ctx.from.id);
      const companion = user.activeCompanion || baseLoobCompanion;

      // Save user message to messages collection
      const messagesCollection = await getCollection('messages');
      const userMessageData = {
        userId: user.telegramId,
        role: 'user',
        content: ctx.message.text,
        length: ctx.message.text.length,
        createdAt: new Date(),
        source: 'telegram',
        chatId: ctx.chat.id.toString()
      };
      await messagesCollection.insertOne(userMessageData);

      // Generate document context using companion's context path
      const docContext = await generateDocContext(
        ctx.message.text,
        astraDb,
        openai,
        companion.contextPath,
        companion.id || 'base-loob'
      );

      // Get recent chat history
      const recentMessages = await messagesCollection.find({
        userId: user.telegramId,
        source: 'telegram',
        chatId: ctx.chat.id.toString()
      }, {
        sort: { createdAt: -1 },
        limit: 10
      }).toArray();

      // Format messages for chat completion
      const chatMessages = [
        {
          role: 'system',
          content: companion.systemPrompt
        },
        // Add context message if available
        ...(docContext ? [{
          role: 'system',
          content: `Here is some relevant context from the knowledge base:\n${docContext}`
        }] : []),
        ...recentMessages.reverse().map(msg => ({
          role: msg.role,
          content: msg.content
        }))
      ];

      // Get chat completion
      const { type, response } = await createChatCompletionWithFallback(
        chatMessages,
        companion.systemPrompt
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

      // Save assistant response to messages collection
      const assistantMessageData = {
        userId: user.telegramId,
        role: 'assistant',
        content: assistantResponse,
        length: assistantResponse.length,
        createdAt: new Date(),
        source: 'telegram',
        chatId: ctx.chat.id.toString(),
        companion: companion.id
      };
      await messagesCollection.insertOne(assistantMessageData);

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
            [
              { text: '🔗 Link Account', url: `${appUrl}/telegram-login` },
              { text: '🌐 Visit Web App', url: appUrl }
            ]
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
  });

} catch (error) {
  console.error('Failed to initialize Telegram bot:', error);
  throw error;
}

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