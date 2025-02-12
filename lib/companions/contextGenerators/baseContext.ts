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
      
      const embedding = await this.generateEmbedding(latestMessage);
      const documents = await this.findRelevantDocuments(embedding, contextPath);

      if (!documents || documents.length === 0) {
        console.log("No relevant documents found in library for context path:", contextPath);
        return "";
      }

      const formattedDocs = documents.map(doc => this.formatDocument(doc));
      return formattedDocs.join("\n\n");

    } catch (error) {
      console.error("Error generating context:", error);
      return "Error retrieving context information. Please try again later.";
    }
  }
} 