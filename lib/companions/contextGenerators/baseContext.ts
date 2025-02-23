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
        return this.BASE_INSTRUCTIONS.replace("[CONTEXT_DOCUMENTS]", 
          "✨ No exact matches - try 'Add to LOOBRARY' to contribute new resources!\n" +
          "Or ask about:\n" +
          "• Nearby creative spaces\n" +
          "• Available equipment\n" +
          "• Collaborative opportunities"
        );
      }

      if (documents.length > 0) {
        const contextFacts = documents.map(doc => this.formatDocument(doc));
        return this.BASE_INSTRUCTIONS.replace("[CONTEXT_DOCUMENTS]", 
          `✅ LOOBRARY MATCHES ✅\n${contextFacts.join("\n")}\n\n` +
          `Click 'More Details' on any resource to view full information!`
        );
      } else {
        return this.BASE_INSTRUCTIONS.replace("[CONTEXT_DOCUMENTS]",
          "✨ No exact matches - try 'Add to LOOBRARY' to contribute new resources!\n" +
          "Or ask about:\n" +
          "• Nearby creative spaces\n" +
          "• Available equipment\n" +
          "• Collaborative opportunities"
        );
      }

    } catch (error) {
      console.error("Error generating context:", error);
      return this.BASE_INSTRUCTIONS.replace("[CONTEXT_DOCUMENTS]", 
        "Current LOOBRARY resources unavailable. Ask specific questions about venues, gear, or talent."
      );
    }
  }
} 