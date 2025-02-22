import { OpenAIStream, StreamingTextResponse } from 'ai';
import OpenAI from 'openai';
import { AstraDB } from "@datastax/astra-db-ts";
import Pusher from 'pusher';
import generateDocContext from './generateDocContext';
import { parseAnalysis } from './utils';
import { getCompanionConfig, generateSystemPrompt } from '@/lib/companions/companionSystem';

// Validate environment variables
const requiredEnvVars = {
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  ASTRA_DB_APPLICATION_TOKEN: process.env.ASTRA_DB_APPLICATION_TOKEN,
  ASTRA_DB_ENDPOINT: process.env.ASTRA_DB_ENDPOINT,
  ASTRA_DB_NAMESPACE: process.env.ASTRA_DB_NAMESPACE,
  TOGETHER_API_KEY: process.env.TOGETHER_API_KEY,
};

// Optional environment variables
const optionalEnvVars = {
  VERCEL_URL: process.env.VERCEL_URL,
};

// Check for missing required environment variables
const missingEnvVars = Object.entries(requiredEnvVars)
  .filter(([key, value]) => !value)
  .map(([key]) => key);

if (missingEnvVars.length > 0) {
  throw new Error(`Missing required environment variables: ${missingEnvVars.join(', ')}`);
}

// Initialize OpenAI and AstraDB
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN,
  process.env.ASTRA_DB_ENDPOINT,
  process.env.ASTRA_DB_NAMESPACE
);

// Initialize Pusher
const pusher = new Pusher({
  appId: "1761208",
  key: "facc28e7df1eec1d7667",
  secret: "79b0023a6876ad35a230",
  cluster: "eu",
  useTLS: true,
});

// Brushstroke actions for visualization
const brushstrokes = [
  "short-stroke",
  "long-stroke",
  "dot",
  "spiral",
  "zigzag",
  "wave",
  "circle",
  "square",
  "triangle",
  "star"
];

// Helper function to generate embeddings with fallback
export async function generateEmbeddingsWithFallback(input: string) {
  // Try OpenAI embeddings first
  try {
    const embeddingResponse = await openai.embeddings.create({
      model: "text-embedding-ada-002",
      input,
    });
    console.log('Using OpenAI embeddings');
    return embeddingResponse.data[0].embedding;
  } catch (error: any) {
    // If quota exceeded, try Together.ai embeddings
    if (error.code === 'insufficient_quota') {
      console.log('OpenAI embeddings quota exceeded, falling back to Together.ai');
      try {
        const togetherResponse = await fetch('https://api.together.xyz/v1/embeddings', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'togethercomputer/m2-bert-80M-8k-base',
            input: input,
          }),
        });
        
        if (!togetherResponse.ok) {
          throw new Error('Together.ai embeddings request failed');
        }
        
        const result = await togetherResponse.json();
        console.log('Using Together.ai embeddings');
        return result.data[0].embedding;
      } catch (togetherError) {
        console.error('Together.ai embeddings fallback failed:', togetherError);
        throw new Error('All available embedding models failed. Please try again later.');
      }
    }
    throw error;
  }
}

// Save a message to the database
async function saveMessageToDatabase(userId: string, content: string, role: string, analysis: any = null) {
  const messagesCollection = await astraDb.collection("messages");
  
  // Generate embedding with fallback mechanism
  const embedding = await generateEmbeddingsWithFallback(content);

  const messageData = {
    userId,
    role,
    content,
    length: content.length,
    createdAt: new Date(),
    $vector: embedding,
    mood: analysis?.mood,
    keywords: analysis?.keywords,
    drink: analysis?.drink,
    joinCyberdelicSociety: analysis?.joinCyberdelicSociety,
  };
  await messagesCollection.insertOne(messageData);
  console.log(`Saved ${role} message to DB (userId: ${userId})`);
}

// Create error response helper
function createErrorResponse(error: any, status = 500) {
  console.error("Error in chat route:", error);
  return new Response(
    JSON.stringify({
      error: error instanceof Error ? error.message : "An unexpected error occurred",
      details: error instanceof Error ? error.stack : undefined,
    }),
    { status, headers: { "Content-Type": "application/json" } }
  );
}

// Helper function to attempt chat completion with fallback models
export async function createChatCompletionWithFallback(messages: any[], selectedModel = 'gpt-4') {
  // Check if it's a Together.ai model
  if (selectedModel.includes('togethercomputer/') || selectedModel.includes('mistralai/') || selectedModel.includes('zero-one-ai/')) {
    console.log(`Using Together.ai model: ${selectedModel}`);
    try {
      if (!process.env.TOGETHER_API_KEY) {
        throw new Error('Together.ai API key is not configured');
      }
      
      const response = await fetch('https://api.together.xyz/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: selectedModel,
          messages,
          stream: true,
          temperature: 0.7,
          max_tokens: 1024
        }),
      });
      
      if (!response.ok) {
        const errorBody = await response.text().catch(() => 'No error body');
        console.error('Together.ai Error Details:', {
          status: response.status,
          statusText: response.statusText,
          body: errorBody
        });
        throw new Error(`Together.ai request failed: ${response.status} - ${response.statusText}`);
      }
      
      return { type: 'together', response, model: selectedModel };
    } catch (error) {
      console.error('Together.ai Error:', error);
      // Fallback to GPT-3.5 if Together.ai fails
      console.log('Together.ai failed, falling back to GPT-3.5-turbo');
      selectedModel = 'gpt-3.5-turbo';
    }
  }

  // Handle OpenAI models
  try {
    const response = await openai.chat.completions.create({
      model: selectedModel,
      stream: true,
      messages,
    });
    console.log(`Using OpenAI model: ${selectedModel}`);
    return { type: 'openai', response, model: selectedModel };
  } catch (error: any) {
    // Log detailed error information
    console.error(`${selectedModel} Error Details:`, {
      code: error.code,
      type: error.type,
      message: error.message
    });

    // If not already on GPT-3.5, try it as fallback
    if (selectedModel !== 'gpt-3.5-turbo') {
      console.log(`${selectedModel} failed, falling back to GPT-3.5-turbo`);
      try {
        const response = await openai.chat.completions.create({
          model: 'gpt-3.5-turbo',
          stream: true,
          messages,
        });
        return { type: 'openai', response, model: 'gpt-3.5-turbo' };
      } catch (fallbackError) {
        console.error('GPT-3.5 fallback failed:', fallbackError);
      }
    }

    // Final fallback to Mixtral
    console.log('OpenAI services unavailable, falling back to Together.ai Mixtral');
    try {
      const response = await fetch('https://api.together.xyz/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'mistralai/Mixtral-8x7B-Instruct-v0.1',
          messages,
          stream: true,
          temperature: 0.7,
          max_tokens: 1024
        }),
      });
      
      if (!response.ok) {
        throw new Error(`Together.ai request failed: ${response.status}`);
      }
      
      return { type: 'together', response, model: 'Mixtral-8x7B' };
    } catch (togetherError) {
      console.error('Together.ai Error:', togetherError);
      throw new Error('All available models failed. Please try again later.');
    }
  }
}

// Helper function to convert Together.ai stream to proper format
async function* togetherStreamParser(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('No response body');

  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.trim() === '') continue;
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') return;
          try {
            const json = JSON.parse(data);
            if (json.choices?.[0]?.delta?.content) {
              yield {
                id: json.id || crypto.randomUUID(),
                choices: [{
                  delta: {
                    content: json.choices[0].delta.content
                  }
                }]
              };
            }
          } catch (e) {
            console.error('Error parsing Together.ai stream:', e);
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

// Helper function to convert async generator to ReadableStream
function generatorToStream<T>(generator: AsyncGenerator<T>): ReadableStream<T> {
  return new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await generator.next();
        if (done) {
          controller.close();
        } else {
          controller.enqueue(value);
        }
      } catch (error) {
        controller.error(error);
      }
    },
    cancel() {
      generator.return?.(undefined);
    }
  });
}

export async function POST(req: Request) {
  const { messages, userId, connectedLoobricates, companion, llm } = await req.json();

  try {
    // Get the last message
    const lastMessage = messages[messages.length - 1];

    // Log request details
    console.log("=== Chat Request Details ===");
    console.log("Companion:", companion);
    console.log("User ID:", userId);
    console.log("Last Message:", lastMessage.content);

    // Get companion configuration
    const companionConfig = companion ? getCompanionConfig(companion.id) : getCompanionConfig('base-loob');
    console.log("Companion Config:", {
      id: companionConfig.id,
      name: companionConfig.name,
      contextPath: companionConfig.contextPath
    });

    // Check if this is a resource-related prompt and not base-loob
    const isResourcePrompt = lastMessage.content.toLowerCase().includes('resource') || 
                           lastMessage.content.toLowerCase().includes('loobrary');
    const isBaseLoob = companion?.id === 'base-loob' || !companion;
    
    if (isResourcePrompt && !isBaseLoob) {
      // Redirect resource-related queries to base-loob
      return new Response(JSON.stringify({
        content: "I notice you're asking about resources! For resource management and Loobrary features, please switch to Loob (the base companion) who specializes in these tasks. Would you like to know more about my specific capabilities instead?"
      }), { status: 200 });
    }

    // Generate document context using companion's context path
    const docContext = await generateDocContext(
      lastMessage.content, 
      astraDb, 
      openai, 
      companionConfig.contextPath,
      companion?.id || 'base-loob'
    );

    // Generate the full system prompt
    const systemPrompt = companion ? generateSystemPrompt(companion) : generateSystemPrompt({
      id: 'base-loob',
      name: 'Loob',
      description: 'Your guide to navigating the app and discovering resources',
      systemPrompt: '',
      icon: '/favicon.ico',
      isBaseCompanion: true
    });

    // Create the messages array with the system prompt
    const chatMessages = [
      {
        role: 'system',
        content: systemPrompt
      },
      // Add context message if available
      ...(docContext ? [{
        role: 'system',
        content: `Here is some relevant context from the knowledge base:\n${docContext}`
      }] : []),
      ...messages
    ];

    // Create stream using fallback mechanism with selected model
    const { type, response, model } = await createChatCompletionWithFallback(chatMessages, llm);
    console.log(`Using model: ${model}`);

    // Create and return the streaming response
    let stream;
    if (type === 'openai') {
      stream = OpenAIStream(response as any, {
        async onCompletion(completion) {
          try {
            const analysis = parseAnalysis(completion);
            if (analysis) {
              await saveMessageToDatabase(userId || 'anonymous', completion, 'assistant', analysis);
              // Trigger Pusher event for visualization
              const randomAction = brushstrokes[Math.floor(Math.random() * brushstrokes.length)];
              await pusher.trigger("loob-channel", randomAction, {
                message: "New message saved",
              });
            }
          } catch (error) {
            console.error("Error in completion handler:", error);
          }
        },
      });
    } else {
      const togetherStream = togetherStreamParser(response as Response);
      stream = generatorToStream(togetherStream);
    }

    return new StreamingTextResponse(stream);
  } catch (error) {
    return createErrorResponse(error);
  }
}
