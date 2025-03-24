import { OpenAIStream, StreamingTextResponse } from 'ai';
import OpenAI from 'openai';
import { AstraDB } from "@datastax/astra-db-ts";
import Pusher from 'pusher';
import generateDocContext from './generateDocContext';
import { parseAnalysis } from './utils';
import { getCompanionConfig, generateSystemPrompt } from '@/lib/companions/companionSystem';

// Default model to use if no model is specified
const DEFAULT_MODEL = 'groq-mixtral-8x7b';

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
export async function createChatCompletionWithFallback(messages: any[], selectedModel = 'groq-mixtral-8x7b') {
  // Debug log for initial model selection
  console.log(`🔍 createChatCompletionWithFallback called with model: ${selectedModel}`);
  
  // Add formatting instructions for all models
  const formattingInstructions = {
    role: "system",
    content: `Always format your responses clearly and professionally using Markdown.

For structured content like lists, principles, or numbered items:
1. Use proper Markdown numbered lists (1., 2., etc.)
2. Use **bold** for emphasis on important terms
3. Use proper headers (## for sections) when appropriate
4. Create clear paragraph breaks between topics
5. Format quotations and special content with > blockquotes
6. When showing Burning Man principles or similar numbered items, format them as "1. **Principle Name**: Description"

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

CAMP FORMATTING REQUIREMENTS:
Always format camp information like this:

--- ✨ CAMP NAME ✨ ---

📍 LOCATION (e.g., "7:30 & D")

🔥 OFFERINGS: Brief list of main activities

💫 DESCRIPTION: Short engaging description (1-2 sentences)

Example:

--- ✨ CAMP ODYSSEY ✨ ---

📍 9:00 & C

🔥 OFFERINGS: Yoga Sessions, Meditation Circles, Wellness Workshops

💫 DESCRIPTION: A transformative journey with daily yoga and meditation. Perfect for finding your center in the dust.

IMPORTANT NOTES:
- Always use "---" separators between camps
- Include emojis as shown for visual hierarchy
- Keep descriptions concise and engaging
- NEVER use JSON, HTML tags, or markup in your response
- Present at most 3 camps that match the user's needs

For regular text, use these formatting guidelines:
- Use emoji as visual markers when appropriate
- Format names with **bold**
- Use bullet lists for related items
- Present only 2-3 highly relevant items that match the query
- Ensure consistent formatting throughout your response

Remember that your responses will be rendered in a mobile-friendly chat interface.`
  };

  // Check if it's an Anthropic Claude model
  if (selectedModel.includes('anthropic-claude') && !process.env.ANTHROPIC_API_KEY) {
    console.log(`⭐ Preferred model is Anthropic but no API key is available.`);
    console.log(`⭐ Falling back to Together.ai model: groq-mixtral-8x7b`);
    selectedModel = 'groq-mixtral-8x7b';
  }

  // Check if it's a Together.ai model
  if (selectedModel.includes('togethercomputer/') || selectedModel.includes('mistralai/') || 
      selectedModel.includes('zero-one-ai/') || selectedModel.includes('groq-') || 
      selectedModel.includes('deepseek-ai/')) {
    
    // Check if using DeepSeek model directly
    if (selectedModel.includes('deepseek-ai/')) {
      console.log(`Using DeepSeek model via Together.ai: ${selectedModel}`);
      
      // For DeepSeek models, just use the regular formatting instructions that already include <think> tag guidance
      messages = [formattingInstructions, ...messages];
    } else {
      console.log(`Using Together.ai model: ${selectedModel}`);
      
      // For non-DeepSeek models, use standard instructions
      messages = [formattingInstructions, ...messages];
    }
    
    try {
      if (!process.env.TOGETHER_API_KEY) {
        throw new Error('Together.ai API key is not configured');
      }
      
      // Handle groq-prefixed models by mapping them to appropriate Together.ai models
      let togetherModel = selectedModel;
      if (selectedModel.includes('groq-')) {
        // Map Groq models to their Together.ai equivalents
        if (selectedModel === 'groq-mixtral-8x7b') {
          togetherModel = 'mistralai/Mixtral-8x7B-Instruct-v0.1';
          console.log(`Mapping ${selectedModel} to Together.ai model: ${togetherModel}`);
        } else if (selectedModel === 'groq-llama2-70b') {
          togetherModel = 'togethercomputer/llama-2-70b-chat';
          console.log(`Mapping ${selectedModel} to Together.ai model: ${togetherModel}`);
        } else if (selectedModel === 'groq-gemma-7b') {
          togetherModel = 'google/gemma-7b-it';
          console.log(`Mapping ${selectedModel} to Together.ai model: ${togetherModel}`);
        } else {
          // Default to Mixtral if an unknown Groq model is specified
          togetherModel = 'mistralai/Mixtral-8x7B-Instruct-v0.1';
          console.log(`Unrecognized Groq model, defaulting to ${togetherModel}`);
        }
      } else if (selectedModel === 'mixtral-8x7b-32768') {
        // Handle direct Groq model IDs
        togetherModel = 'mistralai/Mixtral-8x7B-Instruct-v0.1';
        console.log(`Mapping ${selectedModel} to Together.ai model: ${togetherModel}`);
      } else if (selectedModel === 'llama2-70b-4096') {
        togetherModel = 'togethercomputer/llama-2-70b-chat';
        console.log(`Mapping ${selectedModel} to Together.ai model: ${togetherModel}`);
      } else if (selectedModel === 'gemma-7b-it') {
        togetherModel = 'google/gemma-7b-it';
        console.log(`Mapping ${selectedModel} to Together.ai model: ${togetherModel}`);
      } else if (selectedModel.includes('deepseek-ai/')) {
        // DeepSeek models already have the correct formatting for Together.ai
        console.log(`Using DeepSeek model via Together.ai: ${selectedModel}`);
      }
      
      const response = await fetch('https://api.together.xyz/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: togetherModel,
          messages: messages,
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
      
      // Try DeepSeek model as a fallback if we're not already using it
      if (!selectedModel.includes('deepseek-ai/')) {
        console.log('Together.ai model failed, trying DeepSeek-R1-Distill-Llama-70B-free as fallback');
        try {
          const deepSeekModel = 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free';
          
          // No need for special DeepSeek-specific instructions, the formatting instructions already include <think> tag guidance
          const enhancedMessages = [formattingInstructions, ...messages];
          
          const response = await fetch('https://api.together.xyz/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: deepSeekModel,
              messages: enhancedMessages,
              stream: true,
              temperature: 0.7,
              max_tokens: 1024
            }),
          });
          
          if (!response.ok) {
            throw new Error(`DeepSeek fallback failed: ${response.status}`);
          }
          
          console.log('Successfully using DeepSeek fallback model');
          return { type: 'together', response, model: deepSeekModel };
        } catch (deepSeekError) {
          console.error('DeepSeek fallback failed:', deepSeekError);
          // Continue to OpenAI fallback
        }
      }
      
      // Fallback to GPT-3.5 if all Together.ai models fail
      console.log('All Together.ai models failed, falling back to GPT-3.5-turbo');
      selectedModel = 'gpt-3.5-turbo';
    }
  }

  // Handle OpenAI models
  try {
    // Add the formatting instructions to the beginning of messages for OpenAI as well
    const enhancedMessages = [formattingInstructions, ...messages];
    
    const response = await openai.chat.completions.create({
      model: selectedModel,
      stream: true,
      messages: enhancedMessages,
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
        // Make sure enhancedMessages is properly defined in this scope
        const fallbackEnhancedMessages = [formattingInstructions, ...messages];
        
        const response = await openai.chat.completions.create({
          model: 'gpt-3.5-turbo',
          stream: true,
          messages: fallbackEnhancedMessages,
        });
        return { type: 'openai', response, model: 'gpt-3.5-turbo' };
      } catch (fallbackError) {
        console.error('GPT-3.5 fallback failed:', fallbackError);
      }
    }

    // Last resort - try free models through Together.ai if both OpenAI options failed
    if (process.env.TOGETHER_API_KEY) {
      console.log('All OpenAI models failed, trying DeepSeek-R1-Distill-Llama-70B-free via Together.ai');
      try {
        // No need for special DeepSeek-specific instruction, the formatting instructions already include <think> tag guidance
        const enhancedMessages = [formattingInstructions, ...messages];
        
        const response = await fetch('https://api.together.xyz/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free',
            messages: enhancedMessages,
            stream: true,
            temperature: 0.7,
            max_tokens: 1024
          }),
        });
        
        if (!response.ok) {
          // If DeepSeek fails, try Mixtral as a final fallback
          console.log('DeepSeek failed, falling back to Mixtral as final attempt');
          const mixtralResponse = await fetch('https://api.together.xyz/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: 'mistralai/Mixtral-8x7B-Instruct-v0.1',
              messages: enhancedMessages,
              stream: true,
              temperature: 0.7,
              max_tokens: 1024
            }),
          });
          
          if (!mixtralResponse.ok) {
            throw new Error(`Together.ai request failed: ${mixtralResponse.status}`);
          }
          
          return { type: 'together', response: mixtralResponse, model: 'Mixtral-8x7B' };
        }
        
        return { type: 'together', response, model: 'DeepSeek-R1-Distill-Llama-70B' };
      } catch (togetherError) {
        console.error('Together.ai Error:', togetherError);
        throw new Error('All available models failed. Please try again later.');
      }
    }

    throw new Error('All available models failed. Please try again later.');
  }
}

// Helper function to convert Together.ai stream to proper format
async function* togetherStreamParser(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('No response body');

  const decoder = new TextDecoder();
  let buffer = '';
  
  // Track if we're inside a <think> tag section
  let insideThinkTag = false;
  let thinkContent = '';
  let searchForPartialTag = false;
  
  // Track if we're inside a camp card tag
  let insideCampCardTag = false;
  let campCardData = '';
  let campCardContent = '';
  
  // Track if we've yielded a streaming <think> tag
  let hasYieldedStreamingThink = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        // If we have any pending think content when the stream ends, format it
        if (thinkContent && !hasYieldedStreamingThink) {
          if (insideThinkTag) {
            // For streaming case, yield the opening tag and content without closing
            yield `<think>${thinkContent}`;
          } else {
            // For completed think content, yield with closing tag
            yield `<think>${thinkContent}</think>`;
          }
          thinkContent = '';
        }
        
        // Handle any pending camp card content
        if (insideCampCardTag && campCardData) {
          yield `<camp-card data='${campCardData}'>${campCardContent}</camp-card>`;
        }
        
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      
      // Check for partial <think> tags at the end of the previous buffer
      if (searchForPartialTag) {
        searchForPartialTag = false;
        
        // Complete the partial tag if it's there
        if (buffer.startsWith('ink>') || buffer.startsWith('hink>') || buffer.startsWith('ink>')) {
          console.log('Detected partial opening <think> tag completion');
          // We found the completion of a split <think> tag
          insideThinkTag = true;
          hasYieldedStreamingThink = false;
          buffer = buffer.substring(buffer.indexOf('>') + 1);
          continue;
        }
        
        // Check for partial closing think tags
        if (buffer.startsWith('/think>') || buffer.startsWith('think>')) {
          console.log('Detected partial closing </think> tag completion');
          // We found the completion of a split </think> tag
          
          // Simply pass through the raw think tag with proper closing
          yield `<think>${thinkContent}</think>`;
          thinkContent = '';
          insideThinkTag = false;
          hasYieldedStreamingThink = false;
          
          // Process the rest of the buffer after the closing tag
          buffer = buffer.substring(buffer.indexOf('>') + 1);
          continue;
        }
        
        // Check for partial camp card tags
        if (buffer.startsWith('camp-card') || buffer.startsWith('amp-card')) {
          console.log('Detected partial opening camp-card tag completion');
          insideCampCardTag = true;
          campCardData = '';
          campCardContent = '';
          buffer = buffer.substring(buffer.indexOf('data='));
          continue;
        }
        
        if (buffer.startsWith('/camp-card>') || buffer.startsWith('camp-card>')) {
          console.log('Detected partial closing camp-card tag completion');
          
          // Process the camp card data if it exists
          if (campCardData) {
            yield `<camp-card data='${campCardData}'>${campCardContent}</camp-card>`;
          }
          
          insideCampCardTag = false;
          campCardData = '';
          campCardContent = '';
          
          buffer = buffer.substring(buffer.indexOf('>') + 1);
          continue;
        }
      }
      
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.trim() === '') continue;
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') {
            // If we have any pending think content when the stream ends, format it
            if (thinkContent) {
              if (insideThinkTag) {
                // For streaming case, yield the opening tag and content without closing
                yield `<think>${thinkContent}`;
              } else {
                // For completed think content, yield with closing tag
                yield `<think>${thinkContent}</think>`;
              }
              thinkContent = '';
            }
            
            // Handle any pending camp card content
            if (insideCampCardTag && campCardData) {
              yield `<camp-card data='${campCardData}'>${campCardContent}</camp-card>`;
            }
            
            return;
          }
          
          try {
            const json = JSON.parse(data);
            if (json.choices?.[0]?.delta?.content) {
              const contentChunk = json.choices[0].delta.content;
              
              // Handle think tags
              if (contentChunk.includes('<think>')) {
                // Split chunk on <think> tag
                const parts = contentChunk.split('<think>');
                
                // First part is normal content
                if (parts[0]) {
                  yield parts[0];
                }
                
                // Start tracking think content
                insideThinkTag = true;
                
                // Process remaining part of the think content
                const remainingContent = parts[1] || '';
                
                // Check if the closing tag is also in this chunk
                if (remainingContent.includes('</think>')) {
                  // Split on closing tag
                  const thinkParts = remainingContent.split('</think>');
                  thinkContent += thinkParts[0];
                  
                  // Output raw think tag
                  yield `<think>${thinkContent}</think>`;
                  thinkContent = '';
                  insideThinkTag = false;
                  hasYieldedStreamingThink = false;
                  
                  // Yield any content after the closing tag
                  if (thinkParts[1]) {
                    yield thinkParts[1];
                  }
                } else {
                  // Only the opening tag was in this chunk
                  thinkContent += remainingContent;
                  
                  // For streaming, output the opening tag and content as it comes
                  if (!hasYieldedStreamingThink && remainingContent.length > 0) {
                    yield `<think>${remainingContent}`;
                    hasYieldedStreamingThink = true;
                  }
                }
              } else if (contentChunk.includes('</think>')) {
                // Found closing tag
                const parts = contentChunk.split('</think>');
                
                // Add the first part to the think content
                thinkContent += parts[0];
                
                // Output raw think tag
                yield `<think>${thinkContent}</think>`;
                thinkContent = '';
                insideThinkTag = false;
                hasYieldedStreamingThink = false;
                
                // Yield any content after the closing tag
                if (parts[1]) {
                  yield parts[1];
                }
              } else if (insideThinkTag) {
                // We're inside a think tag, add to the think content
                thinkContent += contentChunk;
                
                // For streaming, update the content as it comes
                if (hasYieldedStreamingThink) {
                  yield contentChunk;
                } else if (contentChunk.length > 0) {
                  // First time yielding this streaming think content
                  yield `<think>${contentChunk}`;
                  hasYieldedStreamingThink = true;
                }
              } else if (contentChunk.includes('<camp-card')) {
                // Handle the start of a camp card
                const parts = contentChunk.split('<camp-card');
                
                // Output any content before the camp-card tag
                if (parts[0]) {
                  yield parts[0];
                }
                
                insideCampCardTag = true;
                
                // Process the remaining part to check for data attribute
                const remainingContent = parts[1] || '';
                
                // If we have the full tag in this chunk, process it
                if (remainingContent.includes('</camp-card>')) {
                  // This is a complete camp card tag
                  const fullTag = `<camp-card${remainingContent.split('</camp-card>')[0]}</camp-card>`;
                  
                  // Use regex to extract data
                  const dataMatch = fullTag.match(/data=['"]({.*?})['"]/);
                  if (dataMatch && dataMatch[1]) {
                    yield fullTag;
                  } else {
                    yield parts[0] + remainingContent.split('</camp-card>')[1] || '';
                  }
                  
                  insideCampCardTag = false;
                } else if (remainingContent.includes('data=')) {
                  // We have the opening and data attribute, but not the closing tag yet
                  const dataStart = remainingContent.indexOf('data=');
                  const quoteChar = remainingContent.charAt(dataStart + 5); // Get quote character (' or ")
                  
                  if (quoteChar === "'" || quoteChar === '"') {
                    const dataEndPos = remainingContent.indexOf(quoteChar, dataStart + 6);
                    
                    if (dataEndPos > -1) {
                      // We have complete data
                      campCardData = remainingContent.substring(dataStart + 6, dataEndPos);
                      
                      // Check if we have content
                      const closingBracketPos = remainingContent.indexOf('>', dataEndPos);
                      if (closingBracketPos > -1) {
                        campCardContent = remainingContent.substring(closingBracketPos + 1);
                      }
                    } else {
                      // Data value starts but doesn't end in this chunk
                      campCardData = remainingContent.substring(dataStart + 6);
                    }
                  }
                }
              } else if (contentChunk.includes('</camp-card>')) {
                // We're closing a camp card tag
                if (insideCampCardTag) {
                  const parts = contentChunk.split('</camp-card>');
                  
                  // Add to the camp card content
                  campCardContent += parts[0];
                  
                  // Output the complete camp card
                  yield `<camp-card data='${campCardData}'>${campCardContent}</camp-card>`;
                  
                  // Reset tracking
                  insideCampCardTag = false;
                  campCardData = '';
                  campCardContent = '';
                  
                  // Yield any content after the closing tag
                  if (parts[1]) {
                    yield parts[1];
                  }
                } else {
                  yield contentChunk;
                }
              } else if (insideCampCardTag) {
                // We're inside a camp card tag
                if (campCardData) {
                  // If we already have the data, this must be content
                  campCardContent += contentChunk;
                } else {
                  // This might contain the data attribute
                  const dataMatch = contentChunk.match(/data=['"]({.*?})['"]/);
                  if (dataMatch && dataMatch[1]) {
                    campCardData = dataMatch[1];
                    
                    // Check if we also have content after the data
                    const closingBracketPos = contentChunk.indexOf('>', contentChunk.indexOf(dataMatch[1]) + dataMatch[1].length);
                    if (closingBracketPos > -1) {
                      campCardContent = contentChunk.substring(closingBracketPos + 1);
                    }
                  } else {
                    // Just add to the content for now
                    campCardContent += contentChunk;
                  }
                }
              } else {
                // Regular content
                yield contentChunk;
              }
            }
          } catch (error) {
            console.error('Error parsing stream data:', error);
            yield line.slice(6);
          }
        }
      }
      
      // Check for potential partial tags at the end of the buffer
      const lastFiveChars = buffer.slice(-5);
      if (lastFiveChars.includes('<')) {
        // There might be a partial tag
        if (lastFiveChars.includes('<th') || lastFiveChars.includes('</th')) {
          searchForPartialTag = true;
          console.log('Detected potential partial think tag, waiting for next chunk');
        } else if (lastFiveChars.includes('<ca') || lastFiveChars.includes('</ca')) {
          searchForPartialTag = true;
          console.log('Detected potential partial camp card tag, waiting for next chunk');
        }
      }
    }
  } catch (error) {
    console.error('Error in stream reading:', error);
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
          // Ensure value is a string before enqueueing
          if (typeof value === 'string') {
            controller.enqueue(value as unknown as T);
          } else if (value !== null && value !== undefined) {
            // If value is an object, try to stringify it
            try {
              const stringValue = String(value);
              controller.enqueue(stringValue as unknown as T);
            } catch (e) {
              console.error('Error converting value to string:', e);
              controller.error(e);
            }
          }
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

export async function POST(req: Request): Promise<Response> {
  const { messages, userId, connectedLoobricates, companion, llm, preferredModel, preferredUseCase } = await req.json();

  try {
    console.log(`Chat Request: ${companion?.id || 'generic'} | User: ${userId?.substring(0, 10) || 'anonymous'}`);
    
    // Get the last message
    const lastMessage = messages[messages.length - 1];

    // Get companion configuration
    const companionConfig = companion ? getCompanionConfig(companion.id) : getCompanionConfig('base-loob');
    
    // Determine which model to use
    // Priority order:
    // 1. Preferred model (if specified in the request)
    // 2. User's model selection from Settings.tsx
    // 3. Default model (DEFAULT_MODEL constant)
    let selectedModel = DEFAULT_MODEL;
    let useCase = preferredUseCase || 'general';
    
    if (preferredModel) {
      // Specific preferred model takes highest priority
      selectedModel = preferredModel;
      
      if (selectedModel.includes('anthropic-claude') && !process.env.ANTHROPIC_API_KEY) {
        selectedModel = 'groq-mixtral-8x7b';
      }
    } else if (llm) {
      // User's model selection from Settings.tsx
      selectedModel = llm;
    }
    
    console.log(`Using model: ${selectedModel}`);

    // Get context generator for the companion
    let contextGenerator = null;
    if (companion) {
      try {
        // Import the context generator
        const ContextGeneratorClass = await import(`@/lib/companions/contextGenerators/${companion.id}Context`).then(
          module => module.default
        ).catch(() => {
          console.log(`No specialized context generator found for ${companion.id}, using base context generator`);
          return (import('@/lib/companions/contextGenerators/baseContext').then(
            module => module.default
          ));
        });
        
        // Initialize the context generator with the database connection
        contextGenerator = new ContextGeneratorClass(astraDb, openai);
      } catch (error) {
        console.error(`Error loading context generator for ${companion.id}:`, error);
      }
    }

    // Check if we should force RAG mode once and store the result
    const message = lastMessage.content;
    const hasCampTerms = companion?.id === 'ash' ? shouldForceRAGMode(message) : false;
    const shouldUseRAG = companion?.useRAG || (companion?.id === 'ash' && hasCampTerms);
    
    // Log RAG decision once
    if (shouldUseRAG) {
      console.log("[RAG Mode] Message:", message.substring(0, 30) + "...");
      console.log("[RAG Mode] Contains camp terms:", hasCampTerms);
    }

    // Generate embeddings for the user's message if needed for RAG
    let embedding: number[] | null = null;
    try {
      // Only generate embeddings if RAG is needed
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
        // Capture start time for performance measurement
        const startTime = Date.now();
        
        docContext = await generateDocContext(
          embedding,
          companion?.contextPath,
          companion?.id,
          contextGenerator,
          undefined
        );
        
        // Calculate time taken and log detailed context info
        const timeMs = Date.now() - startTime;
        
        // Log brief document context info
        if (docContext) {
          // Estimate tokens (rough approximation: ~4 chars per token)
          const estimatedTokens = Math.round(docContext.length / 4);
          console.log(`\n✅ [RAG] Results Summary:`);
          console.log(`  - Context size: ${docContext.length} characters (est. ${estimatedTokens} tokens)`);
          console.log(`  - Retrieval time: ${timeMs}ms`);
          
          // Log a preview of the context content (first 100 chars)
          if (docContext.length > 0) {
            console.log(`  - Preview: "${docContext.substring(0, 100).replace(/\n/g, ' ')}..."`);
          }
          
          // Show if the context contains camp information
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
      
      // Add important instruction about using only data from context
      const databaseInstruction = `
IMPORTANT DATABASE INSTRUCTION: 
1. ONLY mention Burning Man camps that are present in the relevant context provided below.
2. When answering camp-related questions, ONLY use information from the Camp Data section below.
3. DO NOT invent or hallucinate camps that aren't explicitly mentioned in the context.
4. If specific camps matching the query aren't in the context, clearly state that you don't have information about those specific camps. 
5. DO NOT pretend to have information about camps that aren't in the context.
      `;
      
      // Add to system message
      const contextMsg = {
        role: 'system',
        content: databaseInstruction + docContext
      };
      
      // Insert context at appropriate position (after system messages, before user/assistant)
      let hasInsertedContext = false;
      for (let i = 0; i < messages.length; i++) {
        if (messages[i].role !== 'system') {
          messages.splice(i, 0, contextMsg);
          hasInsertedContext = true;
          break;
        }
      }
      
      // If no insertion point found, just append
      if (!hasInsertedContext) {
        messages.push(contextMsg);
      }
    }

    // Get chat completion
    const { type, response, model } = await createChatCompletionWithFallback(messages, selectedModel);

    // Update and log the actual model used (which may have changed due to fallbacks)
    if (model !== selectedModel) {
      console.log(`⚠️ Model fallback: ${selectedModel} → ${model}`);
      selectedModel = model;
    }

    // Create stream using fallback mechanism with selected model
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
      // For all non-OpenAI models (Together.ai, etc.)
      const togetherStream = togetherStreamParser(response as Response);
      stream = generatorToStream(togetherStream);
    }

    return new StreamingTextResponse(stream);
  } catch (error) {
    return createErrorResponse(error);
  }
}