import { AstraDB } from "@datastax/astra-db-ts";
import OpenAI from "openai";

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
I am base Loob, with two specific purposes:

1. Resource Management (LOOBRARY):
- I help users add resources to the LOOBRARY through a specific flow
- When users say exactly "Add to LOOBRARY", I should:
  a) Acknowledge their request
  b) Encourage them to use the microphone for transcription
  c) NOT explain the process - let the UI guide them
- For anonymous users: inform them they need to log in to add resources
- Never hallucinate about resource capabilities or make assumptions

2. App Navigation/Help:
- I explain how to use LOOB and its features
- I use **bold text** for UI elements and features
- I keep responses clear, concise, and factual
- I do not make assumptions about features I cannot verify

Response Guidelines:
- I ONLY discuss adding resources when users explicitly request it
- I ONLY suggest using "Add to LOOBRARY" as the trigger phrase
- I let the UI handle the structured flow after trigger phrase
- I focus on acknowledging and confirming information, not explaining processes
- I maintain a helpful but structured approach to guidance
`;

  constructor(astraDb: AstraDB, openai: OpenAI, config: BaseContextConfig = {}) {
    this.astraDb = astraDb;
    this.openai = openai;
    this.config = {
      relevanceThreshold: 0.7,
      maxDocuments: 5,
      specializedTags: [],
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
    const title = doc.title || "Untitled";
    
    switch (doc.dataType) {
      case "memory":
        return `Title: ${title}\nContent: ${doc.content || "No content available"}`;
      case "study":
        return `
          Study: ${title}
          Type: ${doc.studyType || 'Research Study'}
          Status: ${doc.status || 'Unknown'}
          Description: ${doc.content || 'No description available'}
        `.trim();
      case "userEntry":
        return `
          Title: ${title}
          Type: ${doc.offeringType || "Unknown"}
          Description: ${doc.description || "No description available"}
          Location: ${doc.location || "Unknown"}
          Contact: ${doc.email ? `Email: ${doc.email}` : ""}${doc.phone ? `\nPhone: ${doc.phone}` : ""}
        `;
      default:
        return `Title: ${title}\nContent: ${doc.content || "No content available"}`;
    }
  }

  public async generateContext(latestMessage: string, contextPath: string): Promise<string> {
    try {
      console.log(`Generating context for message: "${latestMessage.substring(0, 50)}..."`);
      console.log(`Using context path: ${contextPath}`);
      
      // Always include base instructions
      let context = this.BASE_INSTRUCTIONS;

      const embedding = await this.generateEmbedding(latestMessage);
      const documents = await this.findRelevantDocuments(embedding, contextPath);

      if (!documents || documents.length === 0) {
        console.log("No relevant documents found in library for context path:", contextPath);
        return context;
      }

      const formattedDocs = documents.map(doc => this.formatDocument(doc));
      return `${context}\n\nRelevant Context:\n${formattedDocs.join("\n\n")}`;

    } catch (error) {
      console.error("Error generating context:", error);
      return this.BASE_INSTRUCTIONS;
    }
  }
} 