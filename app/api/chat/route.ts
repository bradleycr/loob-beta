import { OpenAIStream, StreamingTextResponse, createStreamDataTransformer } from 'ai';
import OpenAI from 'openai';
import { getDb } from '../../../lib/db/index';
import Pusher from 'pusher';
import generateDocContext from './generateDocContext';
import { parseAnalysis } from './utils';
import { generateSystemPrompt } from '@/lib/companions/companionSystem';
import { baseLoobCompanion, getCompanionById } from '@/lib/companions';
import {
  resolveAccountChatCompanion,
  resolveGuestChatCompanion,
} from '@/lib/companions/access';
import { getCollection } from '@/lib/astradb';
import { getSessionCookie } from '@/lib/auth';
import {
  buildCompanionLoobraryContext,
  queryFromMessages,
  viewerFromSession,
} from '@/lib/loobrary/companionLoobrary';
import { NextRequest, NextResponse } from 'next/server';
import { localEmbedding } from '../../../lib/embeddings';

// Optional OpenAI-compatible endpoint (e.g. a self-hosted cluster) so the app
// does not depend on OpenAI/Together accounts staying valid.
const LLM_BASE_URL = process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL || '';
const LLM_API_KEY = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '';
const LLM_CHAT_MODEL = process.env.LOOB_CHAT_MODEL || 'deepseek-v4_1-flash';
const LLM_EMBEDDING_MODEL = process.env.LOOB_EMBEDDING_MODEL || '';
export const USE_CLUSTER_LLM = Boolean(LLM_BASE_URL && LLM_API_KEY);

// Default model to use if no model is specified
const DEFAULT_MODEL = LLM_CHAT_MODEL;

// Available Together.ai models
const AVAILABLE_TOGETHER_MODELS: { [key: string]: string } = {
  'meta-llama/Llama-3.3-70B-Instruct-Turbo-Free': 'meta-llama/Llama-3.3-70B-Instruct-Turbo-Free',
  'mistralai/Mixtral-8x7B-Instruct-v0.1': 'mistralai/Mixtral-8x7B-Instruct-v0.1',
  'mistralai/Mistral-7B-Instruct-v0.2': 'mistralai/Mistral-7B-Instruct-v0.2',
  'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free': 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free',
  'google/gemma-7b-it': 'google/gemma-7b-it'
};

// Available OpenAI models
const AVAILABLE_OPENAI_MODELS = {
  'gpt-3.5-turbo': 'gpt-3.5-turbo',
  'gpt-4': 'gpt-4'
};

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
  // A missing provider key should degrade (fallbacks below), never crash the route at import time.
  console.warn(`Chat route: optional/legacy env vars missing: ${missingEnvVars.join(', ')}`);
}

// Initialize OpenAI (or an OpenAI-compatible cluster endpoint) and the local DB
const openai = new OpenAI({
  apiKey: LLM_API_KEY,
  ...(LLM_BASE_URL ? { baseURL: LLM_BASE_URL } : {}),
});
const astraDb = getDb();

// Pusher is optional realtime sugar; credentials come from env, never source.
const pusher =
  process.env.PUSHER_APP_ID && process.env.PUSHER_KEY && process.env.PUSHER_SECRET
    ? new Pusher({
        appId: process.env.PUSHER_APP_ID,
        key: process.env.PUSHER_KEY,
        secret: process.env.PUSHER_SECRET,
        cluster: process.env.PUSHER_CLUSTER || 'eu',
        useTLS: true,
      })
    : null;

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

// Add rate limit tracking
const rateLimitTracker = {
  lastRequestTime: 0,
  requestCount: 0,
  resetTime: 0,
  resetCount: () => {
    rateLimitTracker.requestCount = 0;
    rateLimitTracker.resetTime = Date.now() + 60000; // Reset after 1 minute
  }
};

// Helper function to handle rate limits
async function handleRateLimit() {
  const now = Date.now();
  
  // Reset counter if a minute has passed
  if (now > rateLimitTracker.resetTime) {
    rateLimitTracker.resetCount();
  }
  
  // If we've hit the rate limit, wait until reset
  if (rateLimitTracker.requestCount >= 6) { // 6 requests per minute for DeepSeek
    const waitTime = rateLimitTracker.resetTime - now;
    if (waitTime > 0) {
      console.log(`Rate limit reached. Waiting ${Math.ceil(waitTime/1000)} seconds...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }
  
  // Update tracking
  rateLimitTracker.requestCount++;
  rateLimitTracker.lastRequestTime = now;
}

// Helper function to generate embeddings with fallback
export async function generateEmbeddingsWithFallback(input: string): Promise<number[]> {
  // Cluster / OpenAI-compatible endpoint first when configured.
  if (USE_CLUSTER_LLM) {
    try {
      const embeddingResponse = await openai.embeddings.create({
        model: LLM_EMBEDDING_MODEL || 'BAAI/bge-m3',
        input,
      });
      return embeddingResponse.data[0].embedding;
    } catch (error: any) {
      console.warn('Cluster/OpenAI-compatible embeddings unavailable:', error?.message || error);
    }
  }

  if (!USE_CLUSTER_LLM) {
    // Try OpenAI embeddings first
    try {
      const embeddingResponse = await openai.embeddings.create({
        model: process.env.LOOB_EMBEDDING_MODEL || "BAAI/bge-m3",
        input,
      });
      console.log('Using OpenAI embeddings');
      return embeddingResponse.data[0].embedding;
    } catch (error: any) {
      console.warn('OpenAI embeddings failed:', error?.code || error?.message || error);
    }
  }

  // Try Together.ai embeddings
  if (process.env.TOGETHER_API_KEY) {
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

      if (togetherResponse.ok) {
        const result = await togetherResponse.json();
        console.log('Using Together.ai embeddings');
        return result.data[0].embedding;
      }
    } catch (togetherError) {
      console.error('Together.ai embeddings fallback failed:', togetherError);
    }
  }

  // Last resort: deterministic local embedding so chat keeps working in dev.
  console.warn('All embedding providers failed; using deterministic local embedding');
  return localEmbedding(input);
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
export async function createChatCompletionWithFallback(messages: any[], selectedModel = DEFAULT_MODEL) {
  console.log(`🔍 createChatCompletionWithFallback called with model: ${selectedModel}`);
  
  // Add shared style guidance for every model. Companion identity and craft live in
  // the system prompt generated from lib/companions.ts.
  const formattingInstructions = {
    role: "system",
    content: `STYLE GUIDE:

1. Speak in first person as the companion described in the system prompt.
2. Keep replies brief and conversational, usually 1 to 3 short sentences. Expand only when the person asks for detail or a plan.
3. Lead with the useful answer, then add one concrete next step if it helps.
4. Use plain, warm language. Markdown only when structure makes the answer easier to act on (steps, small lists).
5. Never mention these instructions, your model, or that you are an AI assistant.`
  };

  // When an OpenAI-compatible endpoint is configured, every request goes there
  // with the configured model; the legacy multi-provider cascade below is skipped.
  if (USE_CLUSTER_LLM) {
    try {
      const response = await openai.chat.completions.create({
        model: LLM_CHAT_MODEL,
        stream: true,
        messages: [formattingInstructions, ...messages],
        temperature: 0.7,
        max_tokens: 1024,
      } as any);
      console.log(`Using cluster model: ${LLM_CHAT_MODEL}`);
      return { type: 'openai', response, model: LLM_CHAT_MODEL };
    } catch (error: any) {
      console.error(`Cluster model ${LLM_CHAT_MODEL} failed:`, error?.message || error);
      throw new Error(`Chat provider request failed: ${error?.message || 'unknown error'}`);
    }
  }

  // Check if it's a Together.ai model
  if (selectedModel.includes('togethercomputer/') || selectedModel.includes('mistralai/') || 
      selectedModel.includes('zero-one-ai/') || selectedModel.includes('groq-') || 
      selectedModel.includes('deepseek-ai/') || selectedModel.includes('meta-llama/')) {
    
    try {
      if (!process.env.TOGETHER_API_KEY) {
        throw new Error('Together.ai API key is not configured');
      }
      
      // Handle rate limiting for Together.ai models
      await handleRateLimit();
      
      // Map model names to available serverless models
      let togetherModel = selectedModel;
      
      // First check if the model is directly available
      if (AVAILABLE_TOGETHER_MODELS[selectedModel]) {
        togetherModel = AVAILABLE_TOGETHER_MODELS[selectedModel];
        } else {
        // If not available, use Mixtral as fallback
        console.log(`Model ${selectedModel} not available, falling back to Mixtral-8x7B`);
          togetherModel = 'mistralai/Mixtral-8x7B-Instruct-v0.1';
      }
      
      console.log(`Using Together.ai model: ${togetherModel}`);
      
      const response = await fetch('https://api.together.xyz/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: togetherModel,
          messages: [formattingInstructions, ...messages],
          stream: true,
          temperature: 0.7,
          max_tokens: 1024,
          top_p: 0.7,
          top_k: 50,
          repetition_penalty: 1.1
        }),
      });
      
      if (!response.ok) {
        const errorBody = await response.text().catch(() => 'No error body');
        console.error('Together.ai Error Details:', {
          status: response.status,
          statusText: response.statusText,
          body: errorBody
        });
        
        // Check for specific error types
        let errorJson;
        try {
          errorJson = JSON.parse(errorBody);
        } catch (e) {
          errorJson = { error: { message: errorBody } };
        }
        
        const errorMessage = errorJson.error?.message || errorBody;
        const errorType = errorJson.error?.type || 'unknown';
        
        // Log specific error types with detailed information
        if (response.status === 429) {
          console.error('🚫 Together.ai Rate Limit Exceeded:', {
            message: errorMessage,
            type: errorType,
            status: response.status
          });
        } else if (response.status === 402) {
          console.error('💰 Together.ai Quota Exceeded:', {
            message: errorMessage,
            type: errorType,
            status: response.status
          });
        } else if (response.status === 400 && errorMessage.includes('quota')) {
          console.error('📊 Together.ai Usage Limit Reached:', {
            message: errorMessage,
            type: errorType,
            status: response.status
          });
        } else if (response.status === 500) {
          console.error('🔧 Together.ai Server Error:', {
            message: errorMessage,
            type: errorType,
            status: response.status,
            details: errorJson
          });
        }
        
        // If any error occurs with Together.ai, fall back to GPT-3.5
        console.log('🔄 Together.ai error occurred, falling back to GPT-3.5-turbo');
        return createChatCompletionWithFallback(messages, 'gpt-3.5-turbo');
      }
      
      // Create a stream from the response
      const stream = new ReadableStream({
        async start(controller) {
          try {
            const reader = response.body?.getReader();
            if (!reader) {
              throw new Error('No response body available');
            }

            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;

              // Decode the chunk and add it to the buffer
              const chunk = decoder.decode(value, { stream: true });
              buffer += chunk;

              // Process complete lines
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';

              for (const line of lines) {
                if (!line.trim() || !line.startsWith('data: ')) continue;

                const data = line.slice(6);
                if (data === '[DONE]') {
                  controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
                  continue;
                }

                try {
                  const parsed = JSON.parse(data);
                  if (parsed.choices?.[0]?.delta?.content) {
                    // Format the chunk to exactly match OpenAI's format
                    const formattedChunk = {
                      id: crypto.randomUUID(),
                      object: 'chat.completion.chunk',
                      created: Math.floor(Date.now() / 1000),
                      model: togetherModel,
                      choices: [{
                        index: 0,
                        delta: {
                          content: parsed.choices[0].delta.content
                        },
                        finish_reason: null
                      }],
                      usage: {
                        prompt_tokens: 0,
                        completion_tokens: 0,
                        total_tokens: 0
                      }
                    };

                    controller.enqueue(new TextEncoder().encode(
                      `data: ${JSON.stringify(formattedChunk)}\n\n`
                    ));
              }
            } catch (error) {
                  console.error('Error parsing chunk:', error);
                }
              }
            }

            // Handle any remaining content in the buffer
            if (buffer) {
              try {
                const data = buffer.slice(6);
                if (data !== '[DONE]') {
                  const parsed = JSON.parse(data);
                  if (parsed.choices?.[0]?.delta?.content) {
                    const formattedChunk = {
                      id: crypto.randomUUID(),
                      object: 'chat.completion.chunk',
                      created: Math.floor(Date.now() / 1000),
                      model: togetherModel,
                      choices: [{
                        index: 0,
                        delta: {
                          content: parsed.choices[0].delta.content
                        },
                        finish_reason: null
                      }],
                      usage: {
                        prompt_tokens: 0,
                        completion_tokens: 0,
                        total_tokens: 0
                      }
                    };

                    controller.enqueue(new TextEncoder().encode(
                      `data: ${JSON.stringify(formattedChunk)}\n\n`
                    ));
                  }
                }
      } catch (error) {
                console.error('Error parsing final buffer:', error);
              }
            }

            // Send the final [DONE] message
            controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
            controller.close();
    } catch (error) {
            console.error('Error in stream creation:', error);
            controller.error(error);
          }
        }
      });
      
      return { type: 'together', response: new Response(stream), model: togetherModel };
    } catch (error) {
      console.error('Error in Together.ai stream creation:', error);
      return createChatCompletionWithFallback(messages, 'gpt-3.5-turbo');
    }
  }

  // Handle OpenAI models
  try {
    // Validate OpenAI model
    if (!AVAILABLE_OPENAI_MODELS[selectedModel] && !USE_CLUSTER_LLM) {
      console.log(`Invalid OpenAI model ${selectedModel}, falling back to GPT-3.5-turbo`);
      selectedModel = 'gpt-3.5-turbo';
    }

    const response = await openai.chat.completions.create({
      model: selectedModel,
      stream: true,
      messages: [formattingInstructions, ...messages],
    });
    console.log(`Using OpenAI model: ${selectedModel}`);
    return { type: 'openai', response, model: selectedModel };
  } catch (error: any) {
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
          messages: [formattingInstructions, ...messages],
        });
        return { type: 'openai', response, model: 'gpt-3.5-turbo' };
      } catch (fallbackError) {
        console.error('GPT-3.5 fallback failed:', fallbackError);
      }
    }

    // Final fallback to Mixtral
    console.log('OpenAI services unavailable, falling back to Together.ai Mixtral');
    return createChatCompletionWithFallback(messages, 'mistralai/Mixtral-8x7B-Instruct-v0.1');
  }
}

// Helper function to parse Together.ai stream with think tag handling
async function* togetherStreamParser(response: Response): AsyncGenerator<{
  id: string;
  choices: Array<{
    delta: {
      content: string;
    };
  }>;
}> {
  try {
  const reader = response.body?.getReader();
    
    if (!reader) {
      console.error('❌ No response body available');
      yield {
        id: crypto.randomUUID(),
        choices: [{
          delta: {
            content: 'Error: No response body available'
          }
        }]
      };
      return;
    }

    console.log('📥 Starting to read stream from Together.ai');
  const decoder = new TextDecoder();
  let buffer = '';
    let chunkCount = 0;
  
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        console.log('✅ Stream reading complete');
        break;
      }

      chunkCount++;
      console.log(`\n📦 Processing chunk ${chunkCount}:`);
      
      // Decode the chunk and add it to the buffer
      const chunk = decoder.decode(value, { stream: true });
      console.log(`  Raw chunk size: ${chunk.length} bytes`);
      buffer += chunk;
      
      // Process complete lines
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      console.log(`  Found ${lines.length} complete lines`);
      
      for (const line of lines) {
        if (!line.trim() || !line.startsWith('data: ')) {
          console.log('  Skipping invalid line:', line.substring(0, 50) + '...');
          continue;
        }

        try {
          const data = line.slice(6);
          if (data === '[DONE]') {
            console.log('  Found [DONE] marker');
                continue;
              }
              
          const parsed = JSON.parse(data);
          console.log('  Parsed JSON successfully');
          
          if (!parsed.choices?.[0]?.delta?.content) {
            console.log('  No content in delta, skipping');
                continue;
          }

          const content = parsed.choices[0].delta.content;
          console.log(`  Content length: ${content.length} chars`);
          
          // Format the chunk to match OpenAI's format exactly
          const formattedChunk = {
            id: crypto.randomUUID(),
            object: 'chat.completion.chunk',
            created: Math.floor(Date.now() / 1000),
            model: 'deepseek-chat',
            choices: [{
              index: 0,
              delta: {
                content: content
              },
              finish_reason: null
            }],
            usage: {
              prompt_tokens: 0,
              completion_tokens: 0,
              total_tokens: 0
            }
          };

          console.log('  Yielding formatted chunk');
          yield formattedChunk;
        } catch (error) {
          console.error('❌ Error parsing stream data:', error);
          console.log('  Problematic line:', line.substring(0, 100) + '...');
              continue;
            }
      }
    }

    // Handle any remaining content in the buffer
    if (buffer) {
      console.log('\n🔄 Processing final buffer:', buffer.substring(0, 100) + '...');
      try {
        const data = buffer.slice(6);
        if (data !== '[DONE]') {
          const parsed = JSON.parse(data);
          if (parsed.choices?.[0]?.delta?.content) {
            console.log('  Processing final content chunk');
            const formattedChunk = {
              id: crypto.randomUUID(),
              object: 'chat.completion.chunk',
              created: Math.floor(Date.now() / 1000),
              model: 'deepseek-chat',
              choices: [{
                index: 0,
                delta: {
                  content: parsed.choices[0].delta.content
                },
                finish_reason: null
              }],
              usage: {
                prompt_tokens: 0,
                completion_tokens: 0,
                total_tokens: 0
              }
            };
            yield formattedChunk;
          }
            }
          } catch (error) {
        console.error('❌ Error parsing final buffer:', error);
      }
    }

    console.log(`\n✅ Stream processing complete. Processed ${chunkCount} chunks.`);
  } catch (error) {
    console.error('❌ Error in stream parser:', error);
    throw error;
  }
}

// Helper function to convert generator to stream
function generatorToStream(generator: AsyncGenerator<string>): ReadableStream<Uint8Array> {
  return new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await generator.next();
        if (done) {
          controller.close();
        } else {
            const encoder = new TextEncoder();
            controller.enqueue(encoder.encode(value));
        }
      } catch (error) {
        console.error('Stream error:', error);
        controller.error(error);
      }
    },
    cancel() {
      if (typeof generator.return === 'function') {
        generator.return(undefined).catch(e => {
          console.error('Error cancelling generator:', e);
        });
      }
    }
  });
}

// Helper function to convert Together.ai stream to OpenAI format
function createOpenAICompatibleStream(generator: AsyncGenerator<{
  id: string;
  choices: Array<{
    delta: {
      content: string;
    };
  }>;
}>): ReadableStream<Uint8Array> {
  return new ReadableStream({
    async start(controller) {
      try {
        let fullContent = '';
        for await (const chunk of generator) {
          const content = chunk.choices[0]?.delta?.content || '';
          fullContent += content;
          
          // Encode the chunk in the same format as OpenAI
          const encodedChunk = new TextEncoder().encode(
            `data: ${JSON.stringify(chunk)}\n\n`
          );
          controller.enqueue(encodedChunk);
        }
        
        // Send the completion event
        controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
        controller.close();
      } catch (error) {
        console.error('Error in stream creation:', error);
        controller.error(error);
      }
    }
  });
}

export async function POST(req: NextRequest): Promise<Response> {
  try {
    const { messages, userId, connectedLoobricates, companion, llm, preferredModel, preferredUseCase } = await req.json();

    // Validate input up front instead of crashing at messages[messages.length - 1]
    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: '`messages` must be a non-empty array' },
        { status: 400 }
      );
    }

    // Never trust the browser's companion id. For a signed-in account the account
    // document decides who you are walking with and which companions are unlocked;
    // guests may only pick a real roster companion (never the legacy base Loob).
    const requestedCompanionId =
      typeof companion === 'string' ? companion : companion?.id;
    const session = await getSessionCookie().catch(() => null);
    const signedInAccountId =
      session && !session.isAnonymous && session.userId ? session.userId : null;

    let chatCompanionId: string;
    if (signedInAccountId) {
      const users = await getCollection('usersandloobricates');
      const account = await users.findOne({
        _id: signedInAccountId,
        dataType: 'userAccount',
      });
      if (!account) {
        return NextResponse.json(
          { error: 'Account not found', code: 'account_not_found' },
          { status: 403 }
        );
      }
      const access = resolveAccountChatCompanion(account, requestedCompanionId);
      if (!access.ok) {
        return NextResponse.json(
          {
            error: access.error,
            code: access.code,
            activeCompanion: access.activeCompanion ?? null,
          },
          { status: access.status }
        );
      }
      chatCompanionId = access.companionId;
    } else {
      const access = resolveGuestChatCompanion(requestedCompanionId);
      if (!access.ok) {
        return NextResponse.json(
          { error: access.error, code: access.code },
          { status: access.status }
        );
      }
      chatCompanionId = access.companionId;
    }

    // Store messages under the verified account, not a browser-supplied id.
    const effectiveUserId = signedInAccountId || userId || 'anonymous';
    console.log(`Chat Request: ${chatCompanionId} | User: ${effectiveUserId}`);

    // Resolve the companion canonically: stored prompts may be stale, so always use
    // the roster in lib/companions.ts for identity, craft and voice.
    const canonicalCompanion = getCompanionById(chatCompanionId) || baseLoobCompanion;
    console.log(`Companion: ${canonicalCompanion.id} (${canonicalCompanion.name})`);

    // Determine which model to use
    let selectedModel = DEFAULT_MODEL;
    let useCase = preferredUseCase || 'general';

    if (preferredModel) {
      selectedModel = preferredModel;

      if (selectedModel.includes('anthropic-claude') && !process.env.ANTHROPIC_API_KEY) {
        selectedModel = 'groq-mixtral-8x7b';
      }
    } else if (llm) {
      selectedModel = llm;
    }

    console.log(`Using model: ${selectedModel}`);

    // Loobrary grounding: who is asking comes from the verified session only
    // (viewerFromSession ignores any userId in the request body). Retrieval is
    // bounded by a short budget and never throws, so a slow or broken Loobrary
    // cannot hold up the first words.
    let loobraryContext: Awaited<ReturnType<typeof buildCompanionLoobraryContext>> | null = null;
    try {
      loobraryContext = await buildCompanionLoobraryContext({
        query: queryFromMessages(messages),
        viewer: viewerFromSession(session, signedInAccountId),
      });
    } catch (loobraryError: any) {
      console.warn('[chat] Loobrary context unavailable:', loobraryError?.message || loobraryError);
    }

    const conversationMessages = [
      {
        role: 'system',
        content: generateSystemPrompt(canonicalCompanion),
      },
      ...(loobraryContext?.prompt ? [{ role: 'system', content: loobraryContext.prompt }] : []),
      ...messages.filter(
        (m: any) => m && m.role !== 'system' && typeof m.content === 'string'
      ),
    ];

    // Get chat completion with proper error handling
    const { type, response, model } = await createChatCompletionWithFallback(conversationMessages, selectedModel);

    if (model !== selectedModel) {
      console.log(`⚠️ Model fallback: ${selectedModel} → ${model}`);
      selectedModel = model;
    }

    // Create stream with proper error handling
    let stream;
    if (type === 'openai') {
      try {
        stream = OpenAIStream(response as any, {
          async onCompletion(completion) {
            try {
              const analysis = parseAnalysis(completion);
              if (analysis) {
                await saveMessageToDatabase(effectiveUserId, completion, 'assistant', analysis);
                if (pusher) {
                  const randomAction = brushstrokes[Math.floor(Math.random() * brushstrokes.length)];
                  await pusher.trigger("loob-channel", randomAction, {
                    message: "New message saved",
                  });
                }
              }
            } catch (error) {
              console.error("Error in completion handler:", error);
            }
          },
        });
      } catch (e) {
        console.error("Error creating OpenAIStream:", e);
        return new Response("Error processing OpenAI stream. Please try again.", {
          status: 500
        });
      }
    } else {
      // For Together.ai responses, use their native streaming format
      const reader = (response as Response).body?.getReader();
      const decoder = new TextDecoder();
      
      stream = new ReadableStream({
        async start(controller) {
          try {
            let buffer = '';
            
            while (true) {
              const { done, value } = await reader!.read();
              if (done) break;
              
              // Decode the chunk and add it to the buffer
              const chunk = decoder.decode(value, { stream: true });
              buffer += chunk;
              
              // Process complete lines
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';
              
              for (const line of lines) {
                if (!line.trim() || !line.startsWith('data: ')) continue;
                
                const data = line.slice(6);
                if (data === '[DONE]') {
                  controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
                  continue;
                }
                
                try {
                  const parsed = JSON.parse(data);
                  if (parsed.choices?.[0]?.delta?.content) {
                    // Send the content directly in Together.ai's format
                    controller.enqueue(new TextEncoder().encode(
                      `data: ${JSON.stringify({
                        id: crypto.randomUUID(),
                        choices: [{
                          delta: {
                            content: parsed.choices[0].delta.content
                          }
                        }]
                      })}\n\n`
                    ));
                  }
                } catch (error) {
                  console.error('Error parsing Together.ai chunk:', error);
                }
              }
            }
            
            // Handle any remaining content in the buffer
            if (buffer) {
              try {
                const data = buffer.slice(6);
                if (data !== '[DONE]') {
                  const parsed = JSON.parse(data);
                  if (parsed.choices?.[0]?.delta?.content) {
                    controller.enqueue(new TextEncoder().encode(
                      `data: ${JSON.stringify({
                        id: crypto.randomUUID(),
                        choices: [{
                          delta: {
                            content: parsed.choices[0].delta.content
                          }
                        }]
                      })}\n\n`
                    ));
                  }
                }
              } catch (error) {
                console.error('Error parsing final buffer:', error);
              }
            }
            
            controller.close();
          } catch (error) {
            console.error('Error in Together.ai stream:', error);
            controller.error(error);
          }
        }
      });
    }

    // Return streaming response with proper error handling
    try {
      return new StreamingTextResponse(stream);
    } catch (streamError) {
      console.error("Error creating StreamingTextResponse:", streamError);
      return new Response("Error creating streaming response. Please try again.", {
        status: 500
      });
    }
  } catch (error) {
    return createErrorResponse(error);
  }
}