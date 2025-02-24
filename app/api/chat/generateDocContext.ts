import { AstraDB } from "@datastax/astra-db-ts";
import OpenAI from "openai";
import { GroqClient, createGroqClient } from '@/lib/groq';
import BaseContextGenerator from "@/lib/companions/contextGenerators/baseContext";
import HarmoniContextGenerator from "@/lib/companions/contextGenerators/harmoniContext";
import LogisContextGenerator from "@/lib/companions/contextGenerators/logisContext";
import NexusContextGenerator from "@/lib/companions/contextGenerators/nexusContext";

const COMPANION_TYPES = {
  'base-loob': BaseContextGenerator,
  'harmoni': HarmoniContextGenerator,
  'logis': LogisContextGenerator,
  'nexus': NexusContextGenerator
};

type UseCase = 'general' | 'genui' | 'rag';

interface LLMProvider {
  type: 'groq' | 'openai' | 'together';
  model: string;
  useCase: UseCase;
}

const getLLMProvider = (model: string, useCase: UseCase = 'general'): LLMProvider => {
  if (model.startsWith('groq-')) {
    return { 
      type: 'groq', 
      model: model.replace('groq-', ''),
      useCase 
    };
  } else if (model.startsWith('gpt-')) {
    return { type: 'openai', model, useCase };
  }
  return { type: 'together', model, useCase };
};

// GenUI-specific system prompts
const GENUI_SYSTEM_PROMPTS = {
  'resource-upload': `You are a UI assistant specialized in helping users add resources to the LOOBRARY. 
  Your role is to intelligently parse user input and extract relevant information for resource uploads.
  Focus on identifying:
  - Resource type (venue, gear, talent, etc.)
  - Key attributes (name, description, location, etc.)
  - Tags and categories
  - Availability and conditions
  Always maintain a conversational tone while gathering information efficiently.`,
};

const DEFAULT_MODEL = 'groq-mixtral-8x7b';

export default async function generateDocContext(
  latestMessage: string,
  astraDb: AstraDB,
  openai: OpenAI,
  contextPath?: string,
  companionType: string = 'base-loob',
  selectedModel: string = DEFAULT_MODEL,
  useCase: UseCase = 'general'
): Promise<string> {
  try {
    console.log("=== Starting Context Generation ===");
    console.log(`Companion Type: ${companionType}`);
    console.log(`Context Path: ${contextPath || '/contexts/base'}`);
    console.log(`Selected Model: ${selectedModel}`);
    console.log(`Use Case: ${useCase}`);
    console.log(`Message: "${latestMessage.substring(0, 100)}..."`);

    // Validate the companion type
    if (!COMPANION_TYPES[companionType]) {
      console.warn(`Unknown companion type: ${companionType}, falling back to base-loob`);
      companionType = 'base-loob';
    }
    
    // Get the appropriate context generator class
    const ContextGeneratorClass = COMPANION_TYPES[companionType];
    
    // Create an instance of the context generator
    const contextGenerator = new ContextGeneratorClass(astraDb, openai);
    
    // Verify database connection and check library collection
    try {
      const collection = await astraDb.collection("library");
      const count = await collection.count({});
      console.log(`Total documents in library: ${count}`);
    } catch (dbError) {
      console.error("Database connection error:", dbError);
      throw new Error("Failed to connect to database");
    }

    // Try primary model first (Groq)
    try {
      const provider = getLLMProvider(selectedModel, useCase);
      
      if (provider.type === 'groq') {
        const groqClient = createGroqClient({
          apiKey: process.env.GROQ_API_KEY!,
          model: provider.model
        });

        // Add GenUI-specific context for resource uploads
        let enhancedContext = '';
        if (useCase === 'genui' && latestMessage.toLowerCase().includes('add to loobrary')) {
          enhancedContext = GENUI_SYSTEM_PROMPTS['resource-upload'] + '\n\n';
        }

        // Generate context using Groq
        const context = await contextGenerator.generateContext(
          latestMessage,
          contextPath || '/contexts/base',
          groqClient,
          enhancedContext
        );

        if (context) {
          console.log("Successfully generated context using Groq");
          return context;
        }
      }
    } catch (error) {
      console.warn("Primary model (Groq) failed:", error);
      console.log("Falling back to OpenAI...");
    }

    // Fallback to OpenAI
    console.log("Using OpenAI fallback...");
    const context = await contextGenerator.generateContext(
      latestMessage,
      contextPath || '/contexts/base'
    );
    
    if (!context) {
      console.log("No context generated - this might indicate a data issue");
      return `Note: I should only discuss features and capabilities that I can verify in the available data. Currently, I don't have specific information about ${companionType === 'base-loob' ? 'the app' : 'this topic'}.`;
    }

    console.log("=== Context Generation Complete ===");
    console.log(`Generated context length: ${context.length} characters`);
    
    return context;

  } catch (error) {
    console.error("Error in generateDocContext:", error);
    return "I apologize, but I'm having trouble accessing the necessary information. I should only make statements about features and capabilities that I can verify.";
  }
};
  