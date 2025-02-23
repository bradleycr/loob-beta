import { NextResponse } from 'next/server';
import { telegramEdgeCollection } from '@/lib/astraDB/edge';
import { verifyTelegramData } from '@/lib/telegram/auth';
import { verifyTelegramPassword } from '@/lib/crypto/edge';
import { TelegramUpdate, TelegramUser } from '@/lib/telegram/types';
import { isRateLimited } from '@/lib/telegram/rateLimit';

export const runtime = 'edge';

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN!;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY!;
const TOGETHER_API_KEY = process.env.TOGETHER_API_KEY!;

// Resource upload state type
interface ResourceUploadState {
  step: 'type' | 'title' | 'description' | 'photos' | 'complete';
  data: {
    offeringType?: 'venue' | 'gear' | 'talent';
    title?: string;
    description?: string;
    photos?: string[];
  };
}

// Edge-compatible Telegram API wrapper
async function sendTelegramMessage(chatId: number, text: string) {
  console.log(`Sending message to chat ${chatId}: ${text}`);
  const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: chatId,
      text: text,
      parse_mode: 'HTML',
    }),
  });

  if (!response.ok) {
    console.error(`Failed to send Telegram message: ${response.statusText}`);
    throw new Error(`Failed to send Telegram message: ${response.statusText}`);
  }

  return response.json();
}

// Store user state in database instead of memory
async function getUserState(chatId: number) {
  const collection = await telegramEdgeCollection('usersandloobricates');
  return await collection.findFirst({
    dataType: 'telegramState',
    chatId: chatId
  });
}

async function setUserState(chatId: number, state: any) {
  const collection = await telegramEdgeCollection('usersandloobricates');
  await collection.updateOne(
    { dataType: 'telegramState', chatId: chatId },
    { $set: { ...state, updatedAt: new Date().toISOString() } },
    { upsert: true }
  );
}

async function deleteUserState(chatId: number) {
  const collection = await telegramEdgeCollection('usersandloobricates');
  await collection.deleteOne({
    dataType: 'telegramState',
    chatId: chatId
  });
}

// Get user by Telegram ID
async function getUserByTelegramId(telegramId: string) {
  const collection = await telegramEdgeCollection('usersandloobricates');
  const users = await collection.find({
    dataType: 'userAccount',
    telegramId: telegramId
  });
  return users[0];
}

export async function POST(req: Request) {
  try {
    console.log('Received Telegram webhook request');
    const update = (await req.json()) as TelegramUpdate;
    console.log('Webhook update:', JSON.stringify(update, null, 2));
    
    const { message } = update;
    if (!message) {
      console.log('No message in update');
      return NextResponse.json({ ok: true });
    }

    const chatId = message.chat.id;
    console.log(`Processing message from chat ${chatId}`);

    // Check rate limit
    if (isRateLimited(chatId)) {
      console.warn(`Rate limit exceeded for chat ID: ${chatId}`);
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
    }

    const text = message.text;
    console.log(`Message text: ${text}`);

    // Handle commands
    if (text?.startsWith('/')) {
      await handleCommand(chatId, text);
      return NextResponse.json({ ok: true });
    }

    // Check if user is authenticated
    const user = await getUserByTelegramId(message.from?.id.toString() || '');
    if (!user) {
      // If not authenticated and not in auth flow, prompt to authenticate
      const state = await getUserState(chatId);
      if (!state?.step?.startsWith('awaiting_')) {
        await sendTelegramMessage(
          chatId,
          'Please authenticate first using /start'
        );
        return NextResponse.json({ ok: true });
      }
      // Handle authentication flow
      await handleAuthFlow(chatId, text || '', message.from);
    } else {
      // Check if in chat mode
      const state = await getUserState(chatId);
      if (state?.flow === 'chat') {
        await handleChat(chatId, text || '', user);
      } else {
        // Handle resource upload flow or other authenticated actions
        await handleAuthenticatedMessage(chatId, message, user);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Telegram webhook error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function handleCommand(chatId: number, command: string) {
  console.log(`Handling command: ${command} for chat ${chatId}`);
  switch (command) {
    case '/start':
      await startAuthFlow(chatId);
      break;
    case '/cancel':
      await cancelAuthFlow(chatId);
      break;
    case '/add':
      await startResourceUpload(chatId);
      break;
    case '/chat':
      await startChat(chatId);
      break;
    case '/help':
      await sendTelegramMessage(
        chatId,
        'Available commands:\n' +
        '/start - Authenticate with your Loob account\n' +
        '/add - Add a new resource to LOOBRARY\n' +
        '/chat - Chat with Loob about resources\n' +
        '/cancel - Cancel current operation\n' +
        '/help - Show this help message'
      );
      break;
    default:
      await sendTelegramMessage(chatId, 'Unknown command. Use /help to see available commands.');
  }
}

async function startResourceUpload(chatId: number) {
  const user = await getUserByTelegramId(chatId.toString());
  if (!user) {
    await sendTelegramMessage(
      chatId,
      'Please authenticate first using /start'
    );
    return;
  }

  await setUserState(chatId, {
    dataType: 'telegramState',
    chatId: chatId,
    flow: 'resource',
    step: 'type',
    data: {}
  });

  await sendTelegramMessage(
    chatId,
    'What type of resource would you like to add?\n\n' +
    '1. Venue/Space\n' +
    '2. Gear/Equipment\n' +
    '3. Talent/Service\n\n' +
    'Please reply with the number or type.'
  );
}

async function handleAuthenticatedMessage(chatId: number, message: any, user: any) {
  const state = await getUserState(chatId);
  if (!state || state.flow !== 'resource') {
    await sendTelegramMessage(
      chatId,
      'Use /add to start adding a resource, or /help to see all commands.'
    );
    return;
  }

  try {
    switch (state.step) {
      case 'type': {
        const type = parseResourceType(message.text);
        if (!type) {
          await sendTelegramMessage(
            chatId,
            'Please choose a valid type:\n\n' +
            '1. Venue/Space\n' +
            '2. Gear/Equipment\n' +
            '3. Talent/Service'
          );
          return;
        }

        await setUserState(chatId, {
          ...state,
          step: 'title',
          data: { ...state.data, offeringType: type }
        });

        await sendTelegramMessage(
          chatId,
          'Great! What would you like to title this resource?'
        );
        break;
      }

      case 'title': {
        await setUserState(chatId, {
          ...state,
          step: 'description',
          data: { ...state.data, title: message.text }
        });

        await sendTelegramMessage(
          chatId,
          'Please provide a detailed description of your resource.'
        );
        break;
      }

      case 'description': {
        await setUserState(chatId, {
          ...state,
          step: 'photos',
          data: { ...state.data, description: message.text }
        });

        await sendTelegramMessage(
          chatId,
          'You can now send photos of your resource (optional).\n' +
          'Send /done when finished or if you don\'t want to add photos.'
        );
        break;
      }

      case 'photos': {
        if (message.text === '/done') {
          await submitResource(chatId, state.data, user);
        } else if (message.photo) {
          // Get the largest photo (last in array)
          const photo = message.photo[message.photo.length - 1];
          const photos = state.data.photos || [];
          
          await setUserState(chatId, {
            ...state,
            data: { 
              ...state.data, 
              photos: [...photos, photo.file_id]
            }
          });

          await sendTelegramMessage(
            chatId,
            `Photo added! Send more photos or /done to finish.`
          );
        } else {
          await sendTelegramMessage(
            chatId,
            'Please send a photo or use /done to finish.'
          );
        }
        break;
      }
    }
  } catch (error) {
    console.error('Error in resource upload flow:', error);
    await sendTelegramMessage(
      chatId,
      'An error occurred. Please try again or use /cancel to start over.'
    );
  }
}

function parseResourceType(text: string): 'venue' | 'gear' | 'talent' | null {
  const normalized = text.toLowerCase().trim();
  
  if (['1', 'venue', 'space'].includes(normalized)) return 'venue';
  if (['2', 'gear', 'equipment'].includes(normalized)) return 'gear';
  if (['3', 'talent', 'service'].includes(normalized)) return 'talent';
  
  return null;
}

async function submitResource(chatId: number, data: any, user: any) {
  try {
    // Prepare resource data
    const resourceData = {
      dataType: 'userEntry',
      title: data.title,
      description: data.description,
      offeringType: data.offeringType,
      photos: data.photos || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'active',
      createdBy: user._id,
      creatorPseudonym: user.pseudonym,
      pseudonym: user.pseudonym,
      email: user.email,
      phone: user.phone
    };

    // Submit to API
    const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/resources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(resourceData)
    });

    if (!response.ok) {
      throw new Error('Failed to submit resource');
    }

    // Clear state and send success message
    await deleteUserState(chatId);
    await sendTelegramMessage(
      chatId,
      '✨ Amazing! Your resource has been added to the LOOBRARY! ✨\n\n' +
      'Would you like to:\n' +
      '1. Add another resource (/add)\n' +
      '2. Chat with me about resources (/chat)\n' +
      '3. See all available commands (/help)'
    );
  } catch (error) {
    console.error('Error submitting resource:', error);
    await sendTelegramMessage(
      chatId,
      '🌧️ Oh no! Something went wrong while adding your resource. Please try again or reach out for support.'
    );
  }
}

async function startAuthFlow(chatId: number) {
  console.log(`Starting auth flow for chat ${chatId}`);
  await setUserState(chatId, { 
    step: 'awaiting_pseudonym', 
    attempts: 0,
    dataType: 'telegramState',
    chatId: chatId
  });
  await sendTelegramMessage(
    chatId,
    '✨ Welcome to LOOB! To get started, please enter your pseudonym:'
  );
}

async function cancelAuthFlow(chatId: number) {
  console.log(`Canceling auth flow for chat ${chatId}`);
  await deleteUserState(chatId);
  await sendTelegramMessage(
    chatId,
    'Authentication cancelled. Use /start to begin again.'
  );
}

async function handleAuthFlow(chatId: number, text: string, from: any) {
  console.log(`Handling auth flow for chat ${chatId} with text: ${text}`);
  const state = await getUserState(chatId);
  if (!state) {
    await sendTelegramMessage(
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
    await sendTelegramMessage(
      chatId,
      'An error occurred. Please try again or use /start to restart.'
    );
  }
}

async function handlePseudonymStep(chatId: number, pseudonym: string, state: any) {
  console.log(`Handling pseudonym step for chat ${chatId} with pseudonym: ${pseudonym}`);
  const collection = await telegramEdgeCollection('usersandloobricates');
  const users = await collection.find({
    pseudonym: pseudonym.trim(),
    dataType: 'userAccount'
  });
  const user = users[0];

  if (!user) {
    state.attempts++;
    if (state.attempts >= 3) {
      await deleteUserState(chatId);
      await sendTelegramMessage(
        chatId,
        '🌧️ Hmm, I couldn\'t find that pseudonym after a few tries. Use /start when you\'re ready to try again!'
      );
      return;
    }
    await setUserState(chatId, state);
    await sendTelegramMessage(
      chatId,
      '🤔 I couldn\'t find that pseudonym. Please try again:'
    );
    return;
  }

  state.tempData = { pseudonym: pseudonym.trim() };
  state.step = 'awaiting_password';
  await setUserState(chatId, state);
  await sendTelegramMessage(
    chatId,
    '✨ Found you! Please enter your password:'
  );
}

async function handlePasswordStep(chatId: number, password: string, state: any, from: any) {
  console.log(`Handling password step for chat ${chatId}`);
  const collection = await telegramEdgeCollection('usersandloobricates');
  const users = await collection.find({
    pseudonym: state.tempData?.pseudonym,
    dataType: 'userAccount'
  });
  const user = users[0];

  if (!user) {
    await deleteUserState(chatId);
    await sendTelegramMessage(
      chatId,
      '🌧️ Something went wrong. Please use /start to try again.'
    );
    return;
  }

  const isValidPassword = await verifyTelegramPassword(password, user.password);
  if (!isValidPassword) {
    state.attempts++;
    if (state.attempts >= 3) {
      await deleteUserState(chatId);
      await sendTelegramMessage(
        chatId,
        '🌧️ Too many incorrect attempts. Please use /start to try again.'
      );
      return;
    }
    await setUserState(chatId, state);
    await sendTelegramMessage(
      chatId,
      '🤔 That password doesn\'t match. Please try again:'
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

  await deleteUserState(chatId);
  await sendTelegramMessage(
    chatId,
    '✨ Wonderful! You\'re all set up!\n\n' +
    'You can now:\n' +
    '🎨 Add resources to the LOOBRARY (/add)\n' +
    '💭 Chat with me about resources (/chat)\n' +
    '❓ See all commands (/help)\n\n' +
    'What would you like to do first?'
  );
}

async function startChat(chatId: number) {
  const user = await getUserByTelegramId(chatId.toString());
  if (!user) {
    await sendTelegramMessage(
      chatId,
      '✨ Welcome to LOOB! Please use /start to authenticate first.'
    );
    return;
  }

  await setUserState(chatId, {
    dataType: 'telegramState',
    chatId: chatId,
    flow: 'chat',
    messages: [{
      role: 'system',
      content: "You are Loob, a friendly and enthusiastic assistant that helps people discover and share resources in the LOOBRARY. You speak in a warm, welcoming tone and use emojis occasionally. You're knowledgeable about creative spaces, equipment, and talents, and you love helping people find what they need or share what they have."
    }]
  });

  await sendTelegramMessage(
    chatId,
    "✨ Hi there! I'm Loob, your friendly LOOBRARY companion!\n\n" +
    "I can help you:\n" +
    "🔍 Discover amazing resources\n" +
    "💫 Learn about creative spaces and equipment\n" +
    "🤝 Connect with talented people\n\n" +
    "What would you like to explore today?"
  );
}

async function handleChat(chatId: number, message: string, user: any) {
  const state = await getUserState(chatId);
  if (!state?.messages) {
    state.messages = [];
  }

  // Add user message to history
  state.messages.push({
    role: 'user',
    content: message
  });

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-3.5-turbo',
        messages: state.messages,
        stream: true,
        temperature: 0.7,
        max_tokens: 1000
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let assistantMessage = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.choices[0]?.delta?.content) {
              assistantMessage += data.choices[0].delta.content;
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    // Add assistant response to history
    state.messages.push({
      role: 'assistant',
      content: assistantMessage
    });

    // Update state with new messages
    await setUserState(chatId, state);

    // Send response to user
    await sendTelegramMessage(chatId, assistantMessage);

  } catch (error) {
    console.error('Chat error:', error);
    await sendTelegramMessage(
      chatId,
      '🌧️ I encountered an error while processing your message. Please try again.'
    );
  }
} 