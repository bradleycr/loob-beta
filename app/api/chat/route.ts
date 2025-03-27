import { OpenAIStream, StreamingTextResponse, createStreamDataTransformer } from 'ai';
import OpenAI from 'openai';
import { AstraDB } from "@datastax/astra-db-ts";
import Pusher from 'pusher';
import generateDocContext from './generateDocContext';
import { parseAnalysis } from './utils';
import { getCompanionConfig, generateSystemPrompt } from '@/lib/companions/companionSystem';
import { NextRequest } from 'next/server';

// Default model to use if no model is specified
const DEFAULT_MODEL = 'mistralai/Mixtral-8x7B-Instruct-v0.1';

// Available Together.ai models
const AVAILABLE_TOGETHER_MODELS = {
  'mistralai/Mixtral-8x7B-Instruct-v0.1': 'mistralai/Mixtral-8x7B-Instruct-v0.1',
  'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free': 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free',
  'mistralai/Mistral-7B-Instruct-v0.2': 'mistralai/Mistral-7B-Instruct-v0.2',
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
export async function createChatCompletionWithFallback(messages: any[], selectedModel = DEFAULT_MODEL) {
  console.log(`🔍 createChatCompletionWithFallback called with model: ${selectedModel}`);
  
  // Add formatting instructions for all models
  const formattingInstructions = {
    role: "system",
    content: `CONVERSATION STYLE REQUIREMENTS:

1. Keep responses EXTREMELY short and casual - like texting a friend
2. Usually just 1-2 sentences per message - brevity is key
3. Use casual language, slang, and natural phrases
4. Skip formal greetings and conclusions
5. Use natural acknowledgments like "yeah," "cool," "gotcha"
6. Never sound like an AI - be human and conversational
7. For detailed info, break it into multiple short messages
8. Don't over-explain - humans are brief when texting
9. Use incomplete sentences and casual punctuation
10. Feel free to use emoji naturally but sparingly 😊

${selectedModel.includes('deepseek-ai') ? `
You are a model that has access to a special feature with <think> tags.

THINKING PROCESS INSTRUCTIONS:
- When answering complex questions, use <think>...</think> tags to show your reasoning process
- IMPORTANT: Always start with <think> and end with </think> - proper tag closing is essential
- The thinking process can be in any format - no special formatting needed inside the tags
- After closing the </think> tag, provide a clear, direct answer
- The content inside <think> tags will be displayed in a collapsible section in the UI

EXAMPLE PROPER FORMAT:
<think>
Let me think about this...
Any reasoning can go here.
</think>

Based on my analysis, the answer is [clear concise response]...` : ''}

CAMP FORMATTING REQUIREMENTS (ONLY WHEN LISTING CAMPS):
Format camp information like this:

✨ CAMP NAME
📍 LOCATION (e.g., "7:30 & D")
🔥 OFFERINGS: Brief list
💫 DESCRIPTION: 1-2 sentences max

Example:
✨ CA
📍 9:00 & C
🔥 OFFERINGS: Yoga, Meditation, Workshops
💫 DESCRIPTION: Daily yoga and meditation. Find your center in the dust.

Present at most 3 camps that match the user's needs.

REMEMBER: In normal chat responses, be ultra-brief and conversational. Don't use formatting unless specifically listing camps.`
  };

  // Check if it's a Together.ai model
  if (selectedModel.includes('togethercomputer/') || selectedModel.includes('mistralai/') || 
      selectedModel.includes('zero-one-ai/') || selectedModel.includes('groq-') || 
      selectedModel.includes('deepseek-ai/')) {
    
    try {
      if (!process.env.TOGETHER_API_KEY) {
        throw new Error('Together.ai API key is not configured');
      }
      
      // Handle rate limiting for Together.ai models
      await handleRateLimit();
      
      // Map model names to available serverless models
      let togetherModel = selectedModel;
      if (selectedModel.includes('groq-')) {
        if (selectedModel === 'groq-mixtral-8x7b') {
          togetherModel = 'mistralai/Mixtral-8x7B-Instruct-v0.1';
        } else if (selectedModel === 'groq-llama2-70b') {
          togetherModel = 'mistralai/Mixtral-8x7B-Instruct-v0.1';
        } else if (selectedModel === 'groq-gemma-7b') {
          togetherModel = 'google/gemma-7b-it';
        } else {
          togetherModel = 'mistralai/Mixtral-8x7B-Instruct-v0.1';
        }
      }
      
      // Check if the model is available
      if (!AVAILABLE_TOGETHER_MODELS[togetherModel]) {
        console.log(`Model ${togetherModel} not available, falling back to Mixtral-8x7B`);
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
        
        // If rate limited or model not available, fall back to GPT-3.5
        if (response.status === 429 || response.status === 400) {
          console.log('Together.ai model failed, falling back to GPT-3.5-turbo');
          return createChatCompletionWithFallback(messages, 'gpt-3.5-turbo');
        }
        
        throw new Error(`Together.ai request failed: ${response.status} - ${response.statusText}`);
      }
      
      // Create a stream from the response
      const stream = new ReadableStream({
        async start(controller) {
          try {
            for await (const chunk of togetherStreamParser(response)) {
              controller.enqueue(new TextEncoder().encode(chunk));
            }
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
    if (!AVAILABLE_OPENAI_MODELS[selectedModel]) {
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
async function* togetherStreamParser(response: Response) {
  try {
    const reader = response.body?.getReader();
    
    if (!reader) {
      console.error('No response body available');
      yield "Error: No response body available";
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let insideThinkTag = false;
    let thinkContent = '';
    let hasYieldedStreamingThink = false;
    
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        // Decode the chunk and add to buffer
        const chunk = decoder.decode(value, { stream: true });
        buffer += chunk;
        
        // Process complete lines from the buffer
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          if (line.trim() === '') continue;
          
          // Handle SSE format
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            
            try {
              // Try to parse the JSON data
              const json = JSON.parse(data);
              const content = json.choices?.[0]?.delta?.content || json.choices?.[0]?.text || '';
              
              if (!content) continue;
              
              // Process the content for think tags
              if (!insideThinkTag && content.includes('<think>')) {
                // Found opening tag
                const parts = content.split('<think>');
                if (parts[0]) yield parts[0];
                insideThinkTag = true;
                thinkContent = parts[1] || '';
                hasYieldedStreamingThink = false;
              }
              else if (insideThinkTag && content.includes('</think>')) {
                // Found closing tag
                const parts = content.split('</think>');
                thinkContent += parts[0];
                
                // Format the thinking content
                const formattedThinking = `
<div class="thinking-content" data-thinking="true">
  <details>
    <summary>View reasoning process</summary>
    <div class="thinking-details">
${thinkContent.trim()}
    </div>
  </details>
</div>`.trim();
                
                yield formattedThinking;
                
                // Reset thinking tracking
                insideThinkTag = false;
                thinkContent = '';
                hasYieldedStreamingThink = false;
                
                // Process any remaining content after the closing tag
                if (parts[1]) yield parts[1];
              }
              else if (insideThinkTag) {
                // Still inside thinking, accumulate content
                thinkContent += content;
                
                // For streaming, update the content as it comes
                if (!hasYieldedStreamingThink) {
                  yield `<think>${content}`;
                  hasYieldedStreamingThink = true;
                } else {
                  yield content;
                }
              }
              else {
                // Normal text processing - no think tags involved
                yield content;
              }
            } catch (error) {
              console.error('Error parsing JSON data:', error);
              // If we can't parse the JSON, it might be a partial chunk
              // Just pass through the raw data
              yield data;
            }
          }
        }
      }
      
      // Handle any remaining thinking content
      if (insideThinkTag && thinkContent) {
        const formattedThinking = `
<div class="thinking-content" data-thinking="true">
  <details>
    <summary>View reasoning process</summary>
    <div class="thinking-details">
${thinkContent}${buffer}
    </div>
  </details>
</div>`.trim();
        yield formattedThinking;
      } else if (buffer) {
        yield buffer;
      }
    } catch (error) {
      console.error('Error in stream reading:', error);
      yield "\n\nError reading stream. Please try again.";
    } finally {
      reader.releaseLock();
    }
  } catch (error) {
    console.error('Error in stream parser:', error);
    yield "\n\nError processing stream. Please try again.";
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

/**
 * Determine if this message should force RAG mode
 * Pure function without side effects
 */
function shouldForceRAGMode(message: string): boolean {
  const lowerMessage = message.toLowerCase();
  
  // Camp-related terms
  const campTerms = [
    "camp", "camps", "burning man", "playa", "black rock", "coffee", "food", 
    "drink", "art", "find", "show", "where", "location", "adult", "theme", "search",
    "database", "looking for", "find me", "tell me about", "what are", "try", "again"
  ];
  
  // Check if any of the camp terms are in the message
  return campTerms.some(term => lowerMessage.includes(term));
}

export async function POST(req: NextRequest): Promise<Response> {
  try {
    const { messages, userId, connectedLoobricates, companion, llm, preferredModel, preferredUseCase } = await req.json();

    console.log(`Chat Request: ${companion?.id || 'generic'} | User: ${userId?.substring(0, 10) || 'anonymous'}`);
    
    // Get the last message
    const lastMessage = messages[messages.length - 1];

    // Get companion configuration
    const companionConfig = companion ? getCompanionConfig(companion.id) : getCompanionConfig('base-loob');
    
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

    // Get context generator for the companion
    let contextGenerator = null;
    if (companion) {
      try {
        const ContextGeneratorClass = await import(`@/lib/companions/contextGenerators/${companion.id}Context`).then(
          module => module.default
        ).catch(() => {
          console.log(`No specialized context generator found for ${companion.id}, using base context generator`);
          return (import('@/lib/companions/contextGenerators/baseContext').then(
            module => module.default
          ));
        });
        
        contextGenerator = new ContextGeneratorClass(astraDb, openai);
      } catch (error) {
        console.error(`Error loading context generator for ${companion.id}:`, error);
      }
    }

    // Check if we should force RAG mode
    const message = lastMessage.content;
    const hasCampTerms = companion?.id === 'ash' ? shouldForceRAGMode(message) : false;
    const shouldUseRAG = companion?.useRAG || (companion?.id === 'ash' && hasCampTerms);
    
    if (shouldUseRAG) {
      console.log("[RAG Mode] Message:", message.substring(0, 30) + "...");
      console.log("[RAG Mode] Contains camp terms:", hasCampTerms);
    }

    // Generate embeddings for RAG if needed
    let embedding: number[] | null = null;
    try {
      if (shouldUseRAG) {
        console.log("Generating embeddings for user message");
        embedding = await generateEmbeddingsWithFallback(message);
        if (embedding) {
          console.log(`✅ Embedding generated for RAG query - dimensions: ${embedding.length}`);
        }
      }
    } catch (embErr) {
      console.error("❌ Error generating embedding:", embErr);
    }

    // Force RAG mode for Ash companion with camp-related queries if needed
    if (companion?.id === 'ash' && hasCampTerms && !companion.useRAG) {
      companion.useRAG = true;
      console.log("🔍 FORCED RAG MODE for Ash companion + camp query");
    }

    // Generate document context with embeddings if available
    let docContext = '';
    if (embedding && shouldUseRAG) {
      console.log(`\n🔎 [RAG] Generating document context for companion: ${companion?.id}`);
      try {
        const startTime = Date.now();
        
        docContext = await generateDocContext(
          embedding,
          companion?.contextPath,
          companion?.id,
          contextGenerator,
          undefined
        );
        
        const timeMs = Date.now() - startTime;
        
        if (docContext) {
          const estimatedTokens = Math.round(docContext.length / 4);
          console.log(`\n✅ [RAG] Results Summary:`);
          console.log(`  - Context size: ${docContext.length} characters (est. ${estimatedTokens} tokens)`);
          console.log(`  - Retrieval time: ${timeMs}ms`);
          
          if (docContext.length > 0) {
            console.log(`  - Preview: "${docContext.substring(0, 100).replace(/\n/g, ' ')}..."`);
          }
          
          const campCount = (docContext.match(/Camp/g) || []).length;
          console.log(`  - Contains references to ${campCount} camps`);
        } else {
          console.log(`\n❌ [RAG] No relevant context generated (${timeMs}ms)`);
        }
      } catch (error) {
        console.error(`\n❌ [RAG] Error generating document context:`, error);
      }
    }

    // Update the system message for Ash to emphasize using only database information
    if (companion?.id === 'ash' && docContext) {
      console.log('[Ash] Adding database instruction to system message');
      
      const databaseInstruction = `
IMPORTANT DATABASE INSTRUCTION: 
1. ONLY mention Burning Man camps that are present in the relevant context provided below.
2. When answering camp-related questions, ONLY use information from the Camp Data section below.
3. DO NOT invent or hallucinate camps that aren't explicitly mentioned in the context.
4. If specific camps matching the query aren't in the context, clearly state that you don't have information about those specific camps. 
5. DO NOT pretend to have information about camps that aren't in the context.
      `;
      
      const contextMsg = {
        role: 'system',
        content: databaseInstruction + docContext
      };
      
      let hasInsertedContext = false;
      for (let i = 0; i < messages.length; i++) {
        if (messages[i].role !== 'system') {
          messages.splice(i, 0, contextMsg);
          hasInsertedContext = true;
          break;
        }
      }
      
      if (!hasInsertedContext) {
        messages.push(contextMsg);
      }
    }

    // Get chat completion with proper error handling
    const { type, response, model } = await createChatCompletionWithFallback(messages, selectedModel);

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
                await saveMessageToDatabase(userId || 'anonymous', completion, 'assistant', analysis);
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
      } catch (e) {
        console.error("Error creating OpenAIStream:", e);
        return new Response("Error processing OpenAI stream. Please try again.", {
          status: 500
        });
      }
    } else {
      // For Together.ai responses, use the custom parser
      const togetherStream = togetherStreamParser(response as unknown as Response);
      stream = generatorToStream(togetherStream);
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