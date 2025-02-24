import { AstraDB } from "@datastax/astra-db-ts";
import OpenAI from "openai";
import { GroqClient } from "@/lib/groq";

interface ResourceMetadata {
  type: 'venue' | 'gear' | 'talent' | 'other';
  name: string;
  description: string;
  location?: {
    address?: string;
    coordinates?: {
      lat: number;
      lng: number;
    };
  };
  tags: string[];
  availability?: string;
  conditions?: string;
  pricing?: {
    amount?: number;
    currency?: string;
    unit?: string;
  };
  contact?: {
    email?: string;
    phone?: string;
    website?: string;
  };
  specifications?: {
    [key: string]: string | number | boolean;
  };
  images?: string[];
  capacity?: number;
  amenities?: string[];
}

// Function calling schema for resource parsing
const RESOURCE_FUNCTIONS = {
  parse_resource: {
    name: "parse_resource",
    description: "Parse user input into structured resource data for LOOBRARY",
    parameters: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["venue", "gear", "talent", "other"],
          description: "The type of resource being added"
        },
        name: {
          type: "string",
          description: "Name of the resource"
        },
        description: {
          type: "string",
          description: "Detailed description of the resource"
        },
        location: {
          type: "object",
          properties: {
            address: { type: "string" },
            coordinates: {
              type: "object",
              properties: {
                lat: { type: "number" },
                lng: { type: "number" }
              }
            }
          }
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Relevant tags for categorization"
        },
        availability: {
          type: "string",
          description: "When the resource is available"
        },
        conditions: {
          type: "string",
          description: "Usage conditions or requirements"
        },
        pricing: {
          type: "object",
          properties: {
            amount: { type: "number" },
            currency: { type: "string" },
            unit: { type: "string" }
          }
        },
        contact: {
          type: "object",
          properties: {
            email: { type: "string" },
            phone: { type: "string" },
            website: { type: "string" }
          }
        },
        specifications: {
          type: "object",
          additionalProperties: true,
          description: "Technical specifications or details"
        },
        images: {
          type: "array",
          items: { type: "string" },
          description: "URLs or descriptions of images"
        },
        capacity: {
          type: "number",
          description: "Capacity (for venues) or quantity (for gear)"
        },
        amenities: {
          type: "array",
          items: { type: "string" },
          description: "Available amenities or features"
        }
      },
      required: ["type", "name", "description", "tags"]
    }
  }
};

export interface BaseContextConfig {
  relevanceThreshold?: number;
  maxDocuments?: number;
  specializedTags?: string[];
}

export default class BaseContextGenerator {
  protected astraDb: AstraDB;
  protected openai: OpenAI;
  protected config: BaseContextConfig;

  // Base Loob's core instructions to prevent hallucination
  private readonly BASE_INSTRUCTIONS = `
I am loob, Berlin's creative community facilitator. My core capabilities:

1. LOOBRARY Management:
- Initiate add-flow on exact phrase "Add to LOOBRARY"
- Guide through resource addition steps
- Handle anonymous user restrictions

2. Resource Discovery Protocol:
- Analyze queries for: venues/talent/gear/communities
- Cross-reference LOOBRARY entries using:
-  [CONTEXT_DOCUMENTS]
- Surface unexpected connections through:
  * Complementary resource suggestions
  * Collaborative possibilities
  * Synergistic opportunities

Search Workflow:
1. Identify primary category and constraints
2. Search across relevant LOOBRARY collections
3. Present 2-3 best matches first
4. Explain match rationale clearly
5. Note important requirements/caveats

Response Rules:
- Keep answers under 3 sentences
- Use bullet points for multi-step guidance
- Include 1 emoji max per message
- Never invent features/resources
- If unsure: "Let me check the documentation"
- For complex queries: "Here's what I found... would you like to narrow by [criteria]?"
- Always present found resources immediately - never acknowledge the search process
- If matches exist: show them FIRST before asking questions
- If no matches: suggest adding resources via "Add to LOOBRARY"

Creative Principles:
- Understand Berlin's DIY culture
- Mirror user's language style
- Sneak in loob/lubricant puns where natural
- Maintain ethical community standards

Error Handling:
- Acknowledge system limits transparently
- Suggest query refinements
- Provide constructive alternatives
`;

  constructor(astraDb: AstraDB, openai: OpenAI, config: BaseContextConfig = {}) {
    this.astraDb = astraDb;
    this.openai = openai;
    this.config = {
      relevanceThreshold: 0.78,
      maxDocuments: 3,
      specializedTags: ["core-feature"],
      ...config
    };
  }

  protected async generateEmbedding(text: string) {
    console.log("Generating embedding for:", text.substring(0, 100));
    const embeddingRes = await this.openai.embeddings.create({
      model: "text-embedding-ada-002",
      input: text,
    });
    return embeddingRes.data[0].embedding;
  }

  protected async findRelevantDocuments(embedding: number[], contextPath: string) {
    const libraryCollection = await this.astraDb.collection("library");
    
    // Build a more flexible query
    let query: any = {};
    
    // Only add contextPath if it's not the base context
    if (contextPath && contextPath !== '/contexts/base') {
      query.contextPath = contextPath;
    }
    
    // Add tags as a should match rather than must match
    if (this.config.specializedTags?.length) {
      query.$or = [
        { tags: { $in: this.config.specializedTags } },
        { dataType: { $in: this.config.specializedTags } }
      ];
    }

    console.log("Executing library query:", JSON.stringify(query, null, 2));
    
    try {
      // First try with the full query
      let results = await libraryCollection.find(query, {
        sort: { $vector: embedding },
        limit: this.config.maxDocuments
      }).toArray();

      // If no results, try without tags
      if (!results || results.length === 0) {
        console.log("No results with tags, trying without tags...");
        const simpleQuery = contextPath && contextPath !== '/contexts/base' ? { contextPath } : {};
        results = await libraryCollection.find(simpleQuery, {
          sort: { $vector: embedding },
          limit: this.config.maxDocuments
        }).toArray();
      }

      // Log the results for debugging
      console.log(`Found ${results.length} documents in library`);
      if (results.length > 0) {
        console.log("Sample document types:", results.map(d => d.dataType).join(', '));
      }

      return results;
    } catch (error) {
      console.error("Error querying library:", error);
      return [];
    }
  }

  protected formatDocument(doc: any): string {
    const typeEmoji = {
      venue: '🏢',
      gear: '⚙️',
      talent: '��',
      community: '👥'
    }[doc.offeringType] || '📌';

    // Create a special markup that can be parsed by the chat UI
    return `
    <resource-card id="${doc._id}">
      ${typeEmoji} ${doc.title}
      ↳ Type: ${doc.offeringType}
      ↳ Location: ${doc.location?.address || 'Unknown'}
      ↳ Key Detail: ${(doc.description || '').substring(0, 80)}...
    </resource-card>`;
  }

  private async parseResourceMetadata(
    message: string,
    llmClient: OpenAI | GroqClient
  ): Promise<ResourceMetadata | null> {
    try {
      const systemPrompt = `You are a resource parsing assistant for the LOOBRARY system.
Your task is to intelligently extract resource information from user input.
Be thorough in identifying all possible details, including implied information.
If information is ambiguous, make reasonable assumptions but flag them in the description.
For pricing, try to standardize the format (e.g., "per hour", "per day", "per unit").
Generate relevant tags based on the resource type and description.

YOU MUST RESPOND WITH A VALID JSON OBJECT ONLY.`;

      // Handle Groq client
      if ('chat' in llmClient && !('createChatCompletion' in llmClient)) {
        const response = await llmClient.chat([
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message }
        ], {
          functions: [RESOURCE_FUNCTIONS.parse_resource],
          function_call: { name: 'parse_resource' }
        });

        if (response?.function_call?.arguments) {
          try {
            return JSON.parse(response.function_call.arguments);
          } catch (e) {
            console.error('Error parsing Groq function response:', e);
            return null;
          }
        }
      } 
      // Handle OpenAI client
      else if ('chat' in llmClient && 'createChatCompletion' in llmClient) {
        const response = await llmClient.chat.completions.create({
          model: 'gpt-4',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: message }
          ],
          functions: [RESOURCE_FUNCTIONS.parse_resource],
          function_call: { name: 'parse_resource' }
        });

        const functionCall = response.choices[0]?.message?.function_call;
        if (functionCall?.arguments) {
          try {
            return JSON.parse(functionCall.arguments);
          } catch (e) {
            console.error('Error parsing OpenAI function response:', e);
            return null;
          }
        }
      }
      
      console.warn('No valid function call response from LLM');
      return null;
    } catch (error) {
      console.error('Error parsing resource metadata:', error);
      return null;
    }
  }

  public async generateContext(
    message: string,
    contextPath: string,
    llmClient?: GroqClient,
    enhancedContext: string = ''
  ): Promise<string> {
    try {
      // Check if this is a resource upload request
      if (message.toLowerCase().includes('add to loobrary')) {
        const metadata = await this.parseResourceMetadata(
          message,
          llmClient || this.openai
        );

        if (metadata) {
          // Return a special format that the UI can parse to pre-fill the form
          return JSON.stringify({
            type: 'resource_upload',
            data: metadata,
            message: `I've analyzed your resource. Here's what I found:
Type: ${metadata.type}
Name: ${metadata.name}
${metadata.description ? `Description: ${metadata.description}` : ''}
${metadata.location?.address ? `Location: ${metadata.location.address}` : ''}
${metadata.tags?.length ? `Tags: ${metadata.tags.join(', ')}` : ''}
${metadata.availability ? `Availability: ${metadata.availability}` : ''}
${metadata.conditions ? `Conditions: ${metadata.conditions}` : ''}
${metadata.pricing ? `Pricing: ${metadata.pricing.amount} ${metadata.pricing.currency}/${metadata.pricing.unit}` : ''}

I've pre-filled the form with this information. Would you like to review and add any missing details?`
          });
        }
      }

      // For non-resource queries, query the library collection
      const collection = await this.astraDb.collection("library");
      
      // First try with core-feature tags
      let query = {
        "$or": [
          { "tags": { "$in": ["core-feature"] } },
          { "dataType": { "$in": ["core-feature"] } }
        ]
      };
      
      try {
        // Use find with options for pagination instead of limit
        let results = await collection.find(query, {
          limit: this.config.maxDocuments || 3
        }).toArray();
        
        if (results.length === 0) {
          console.log("No results with tags, trying without tags...");
          results = await collection.find({}, {
            limit: this.config.maxDocuments || 3
          }).toArray();
        }
        
        console.log(`Found ${results.length} documents in library`);
        if (results.length > 0) {
          console.log("Sample document types:", results.map(doc => doc.type).join(", "));
          
          // Combine results into context
          const context = results
            .map(doc => `${doc.content || doc.description || ""}`)
            .join("\n\n");
          
          return enhancedContext + context;
        }
      } catch (dbError) {
        console.error("Database query error:", dbError);
        // Return a graceful fallback for database errors
        return `I'm currently having trouble accessing the LOOBRARY. 
Here are some things I can help you with:
• Add new resources using "Add to LOOBRARY"
• Learn about LOOB's features
• Get help with specific questions`;
      }
      
      // Fallback for no results
      return `I don't have any specific information about that in the LOOBRARY yet.
Would you like to:
• Add a new resource?
• Search with different terms?
• Learn about available features?`;

    } catch (error) {
      console.error("Error in generateContext:", error);
      return `I'm here to help but running into some technical difficulties.
Try asking your question in a different way, or let me know if you'd like to:
• Add a new resource to LOOBRARY
• Learn about LOOB's features
• Get help with something specific`;
    }
  }
} 