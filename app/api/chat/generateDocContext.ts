import type { DbClient as AstraDB } from '../../../lib/db/index';
import OpenAI from "openai";
import { GroqClient, createGroqClient } from '@/lib/groq';
import BaseContextGenerator from "@/lib/companions/contextGenerators/baseContext";
import HarmoniContextGenerator from "@/lib/companions/contextGenerators/harmoniContext";
import LogisContextGenerator from "@/lib/companions/contextGenerators/logisContext";
import NexusContextGenerator from "@/lib/companions/contextGenerators/nexusContext";
import AshContextGenerator from "@/lib/companions/contextGenerators/ashContext";
import { generateEmbeddingsWithFallback } from './route';

const COMPANION_TYPES = {
  'base-loob': BaseContextGenerator,
  'harmoni': HarmoniContextGenerator,
  'logis': LogisContextGenerator,
  'nexus': NexusContextGenerator,
  'ash': AshContextGenerator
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
  } else if (model.includes('deepseek-ai/')) {
    return { type: 'together', model, useCase };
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
  embeddingOrMessage: number[] | string,
  contextPath: string,
  companionType: string = 'base-loob',
  contextGenerator?: any,
  groqClient?: GroqClient,
): Promise<string> {
  try {
    console.log("=== Starting Context Generation ===");
    console.log(`Companion Type: ${companionType}`);
    console.log(`Context Path: ${contextPath}`);

    // Convert string message to embedding if needed
    let embedding: number[] = [];
    let message = '';
    
    if (typeof embeddingOrMessage === 'string') {
      message = embeddingOrMessage;
      console.log(`Converting message to embedding: "${message.substring(0, 100)}..."`);
      
      try {
        // Use the centralized embedding function
        embedding = await generateEmbeddingsWithFallback(message);
        console.log(`Generated embedding with ${embedding.length} dimensions`);
      } catch (error) {
        console.error("Error generating embedding:", error);
        
        // If we can't generate an embedding but have a contextGenerator with the old interface,
        // we can still try to use it
        if (contextGenerator && typeof contextGenerator.generateContext === 'function') {
          console.log("Falling back to legacy string-based context generation");
          try {
            const context = await contextGenerator.generateContext(
              message,
              contextPath,
              groqClient
            );
            
            if (context) {
              console.log(`Successfully generated context using legacy method`);
              return context;
            }
          } catch (legacyError) {
            console.error("Legacy context generation failed:", legacyError);
          }
        }
        
        // If we reached here, we failed to generate context
        return "";
      }
    } else {
      embedding = embeddingOrMessage;
      console.log(`Using provided embedding with ${embedding.length} dimensions`);
    }

    // Special handling for Ash companion
    if (companionType === 'ash') {
      console.log(`Using specialized Ash context generator for community data`);
      
      try {
        // Check if contextGenerator has the vector-based interface
        if (contextGenerator && contextGenerator.findRelevantDocuments) {
          // Get the relevant documents using the vector embedding
          console.log("Finding relevant camp documents using vector embedding");
          const relevantDocs = await contextGenerator.findRelevantDocuments(embedding, contextPath);
          
          if (relevantDocs && relevantDocs.length > 0) {
            // Don't log the count here, as it's already logged in AshContextGenerator
            
            // Add content evaluation logging
            console.log(`\n📊 RAG EVALUATION - Retrieved ${relevantDocs.length} documents`);
            console.log(`Query compatibility assessment:`);
            
            // Categorize documents by likely relevance based on available fields
            const keyTerms = typeof embeddingOrMessage === 'string' 
              ? embeddingOrMessage.toLowerCase().split(/\s+/).filter(term => term.length > 3)
              : [];
              
            if (keyTerms.length > 0) {
              console.log(`Query terms: ${keyTerms.join(', ')}`);
              
              // Count exact keyword matches in documents
              const keywordMatchCounts = relevantDocs.slice(0, 5).map(doc => {
                const content = (doc.description || doc.content || doc.pageContent || '').toLowerCase();
                const matches = keyTerms.filter(term => content.includes(term));
                return {
                  name: doc.name || doc.title || 'Unknown',
                  matches: matches.length,
                  matchedTerms: matches
                };
              });
              
              console.log(`Keyword match assessment (top 5 docs):`);
              keywordMatchCounts.forEach((doc, i) => {
                console.log(`  Doc #${i+1} "${doc.name}": ${doc.matches}/${keyTerms.length} terms matched (${doc.matchedTerms.join(', ')})`);
              });
            }
            
            // Format the camp data using the formatter if available
            if (contextGenerator.formatCampResults) {
              const context = contextGenerator.formatCampResults(relevantDocs);
              console.log("Formatted camp results with custom formatter");
              return context;
            } else {
              // Basic formatting if formatter not available
              const context = `Found ${relevantDocs.length} relevant community entries:\n\n` + 
                relevantDocs.map(doc => 
                  `ENTRY: ${doc.name || doc.title || 'Unknown'}\n` +
                  `LOCATION: ${doc.location || 'Unknown'}\n` +
                  `DESCRIPTION: ${doc.description?.substring(0, 100) || 'No description'}\n`
                ).join('\n---\n');
              
              return context;
            }
          } else {
            console.log("No relevant camp documents found");
            return "No specific community entries matching this query were found in the database.";
          }
        }
      } catch (error) {
        console.error("Error in Ash context generation:", error);
        return "";
      }
    }
    
    // Handle other companion types with the vector-based approach
    if (contextGenerator) {
      try {
        // Prefer the vector-based interface
        if (contextGenerator.findRelevantDocuments) {
          // New interface with vector embeddings
          const relevantDocs = await contextGenerator.findRelevantDocuments(embedding, contextPath);
          
          if (relevantDocs && relevantDocs.length > 0) {
            console.log(`Found ${relevantDocs.length} relevant documents`);
            
            // Format documents if formatter available
            if (contextGenerator.formatDocuments) {
              const context = contextGenerator.formatDocuments(relevantDocs);
              console.log(`Successfully generated context for ${companionType}`);
              console.log(`Context length: ${context.length} characters`);
              return context;
            } else {
              // Basic formatting
              const context = relevantDocs.map(doc => {
                const title = doc.title || doc.name || 'Unnamed Document';
                const description = doc.description || doc.content || 'No content';
                return `${title}:\n${description.substring(0, 300)}...\n`;
              }).join('\n---\n');
              
              console.log(`Successfully generated context for ${companionType}`);
              return context;
            }
          } else {
            console.log("No relevant documents found");
            return "";
          }
        }
      } catch (error) {
        console.error(`Error in context generation for ${companionType}:`, error);
      }
    }
    
    // Fallback
    console.warn("Context generation methods failed, returning empty context");
    return "";
    
  } catch (error) {
    console.error("Error generating document context:", error);
    return "";
  }
}
  