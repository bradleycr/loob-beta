import { Groq } from 'groq-sdk';
import type { ChatCompletionMessageParam } from 'groq-sdk/resources/chat/completions';

export interface GroqConfig {
  apiKey: string;
  model: string;
}

export class GroqClient {
  private client: Groq;
  private model: string;

  constructor(config: GroqConfig) {
    this.client = new Groq({
      apiKey: config.apiKey,
    });
    this.model = config.model;
  }

  async chat(messages: Array<ChatCompletionMessageParam>, functions?: any) {
    try {
      const completion = await this.client.chat.completions.create({
        messages,
        model: this.model,
        temperature: 0.7,
        max_tokens: 1000,
        functions: functions,
      });

      return completion.choices[0]?.message;
    } catch (error) {
      console.error('Groq API Error:', error);
      throw error;
    }
  }
}

export const createGroqClient = (config: GroqConfig) => {
  return new GroqClient(config);
}; 