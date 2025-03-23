import { GroqClient, createGroqClient } from './groq';
import OpenAI from 'openai';

export interface LLMTestResult {
  provider: string;
  model: string;
  success: boolean;
  responseTime: number;
  error?: string;
}

export const testLLMConfiguration = async (model: string): Promise<LLMTestResult> => {
  const startTime = Date.now();
  
  try {
    if (model.startsWith('groq-')) {
      const groqClient = createGroqClient({
        apiKey: process.env.GROQ_API_KEY!,
        model: model.replace('groq-', '')
      });
      
      await groqClient.chat([
        { role: 'user', content: 'Simple test: Say "Hello from Groq!"' }
      ]);
      
      return {
        provider: 'Groq',
        model,
        success: true,
        responseTime: Date.now() - startTime
      };
    }
    
    // OpenAI models
    else if (model.startsWith('gpt-')) {
      const openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
      
      await openai.chat.completions.create({
        model,
        messages: [{ role: 'user', content: 'Simple test: Say "Hello from OpenAI!"' }]
      });
      
      return {
        provider: 'OpenAI',
        model,
        success: true,
        responseTime: Date.now() - startTime
      };
    }
    
    // Together.ai models (including DeepSeek)
    else {
      const response = await fetch('https://api.together.xyz/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: 'Simple test: Say "Hello from Together.ai!"' }],
          max_tokens: 10,
          temperature: 0.7,
        }),
      });

      if (!response.ok) {
        throw new Error(`Together.ai API error: ${response.statusText}`);
      }

      await response.json();
      
      // Determine if this is a DeepSeek model
      const isDeepSeek = model.includes('deepseek-ai');
      
      return {
        provider: isDeepSeek ? 'DeepSeek (via Together.ai)' : 'Together.ai',
        model,
        success: true,
        responseTime: Date.now() - startTime
      };
    }
  } catch (error) {
    // Determine provider based on model name for error reporting
    let provider = 'Together.ai';
    if (model.startsWith('groq-')) {
      provider = 'Groq';
    } else if (model.startsWith('gpt-')) {
      provider = 'OpenAI';
    } else if (model.includes('deepseek-ai')) {
      provider = 'DeepSeek (via Together.ai)';
    }
    
    return {
      provider,
      model,
      success: false,
      responseTime: Date.now() - startTime,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}; 