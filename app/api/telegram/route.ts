import { NextResponse } from 'next/server';
import { Telegraf } from 'telegraf';
import { message } from 'telegraf/filters';
import { InlineKeyboardMarkup } from '@telegraf/types';
import { getCollection } from '../../../lib/astraDB';
import { createChatCompletionWithFallback } from '../chat/route';
import { baseLoobCompanion } from '../../../lib/companions';
import { ChatCompletionChunk } from 'openai/resources/chat';
import { Stream } from 'openai/streaming';

interface TogetherResponse extends Response {
  body: ReadableStream;
}

type ChatResponse = Stream<ChatCompletionChunk> | TogetherResponse;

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
        await ctx.reply(
          "🎉 Your account has been successfully linked!\n\n" +
          "You now have access to:\n" +
          "• Your personalized companions\n" +
          "• Synchronized chat history\n" +
          "• All your preferences and settings\n\n" +
          "What would you like to do next?",
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '💬 Start Chatting', callback_data: 'chat' }],
                [{ text: '🌐 Visit Web App', url: `${appUrl}` }]
              ]
            }
          }
        );
        return;
      }
      
      // Regular start command
      const welcomeMessage = user.isAnonymous ?
        "Hey! I'm Loob 👋\n\n" +
        "I can help you discover resources and learn about the Loob platform.\n\n" +
        "• Chat with me about resources and communities\n" +
        "• Link your account to access personalized features\n" +
        "• Visit our web app to add and manage resources\n\n" +
        "What would you like to do?" :
        `Welcome back ${user.telegramUsername || 'friend'}! 👋\n\n` +
        "I'm here to help you with:\n" +
        "• Finding and managing resources\n" +
        "• Exploring communities\n" +
        "• Accessing your personalized features\n\n" +
        "What would you like to do?";

      const keyboard = user.isAnonymous ?
        {
          inline_keyboard: [
            [{ text: '🔗 Link Account', url: `${appUrl}/telegram-login` }],
            [{ text: '💬 Chat with Loob', callback_data: 'chat' }],
            [{ text: '🌐 Visit Web App', url: appUrl }]
          ]
        } :
        {
          inline_keyboard: [
            [{ text: '💬 Start Chatting', callback_data: 'chat' }],
            [{ text: '🌐 Visit Web App', url: appUrl }]
          ]
        };

      await ctx.reply(welcomeMessage, { reply_markup: keyboard });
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

      await ctx.reply(
        `I'm ${companion.name}! What would you like to know?\n\n` +
        "I can tell you about:\n" +
        "• How Loob connects people with resources\n" +
        "• Our different communities and their focus\n" +
        "• How to find and share resources\n" +
        "• Tips for getting the most out of Loob",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '🔗 Link Account', url: `${appUrl}/telegram-login` }],
              [{ text: '🌐 Visit Web App', url: appUrl }]
            ]
          }
        }
      );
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