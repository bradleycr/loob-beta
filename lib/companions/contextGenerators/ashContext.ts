import { Message } from '@/types/chat';
import { AstraDB } from '@datastax/astra-db-ts';
import { createClient } from '@supabase/supabase-js';
import OpenAI from 'openai';
import { GroqClient } from '@/lib/groq';
import BaseContextGenerator, { BaseContextConfig, ContextMessage } from './baseContext';
import { getEmbedding } from '@/lib/embedding';

// Environment variables for AstraDB
const ASTRA_DB_APPLICATION_TOKEN = process.env.ASTRA_DB_APPLICATION_TOKEN || '';
const ASTRA_DB_ENDPOINT = process.env.ASTRA_DB_ENDPOINT || '';
const ASTRA_DB_NAMESPACE = process.env.ASTRA_DB_NAMESPACE || '';

interface AshContextConfig extends BaseContextConfig {
  burningManTerms?: string[];
}

// Interface for camp data to ensure consistent formatting
interface CampData {
  name: string;
  description: string;
  location?: string;
  year?: string;
  offerings?: string[];
  events?: string[];
  id?: string;
}

/**
 * Ash Context Generator for Burning Man and burn event information
 * Specializes in accessing the usersandloobricates collection for burn camp information
 */
export default class AshContextGenerator extends BaseContextGenerator {
  private ashConfig: AshContextConfig;
  
  // List of burn-related terms to enhance queries
  private readonly BURN_RELATED_TERMS = [
    'burning man', 'burn', 'black rock city', 'playa', 'camp', 'burner', 'art', 
    'principles', 'regional', 'temple', 'the man', 'dust', 'esplanade', 'camp placement',
    'dancing', 'music', 'performance', 'fire', 'installation', 'party', 'gifting'
  ];

  // The 10 Principles of Burning Man
  private readonly BURN_PRINCIPLES = `
    The Ten Principles of Burning Man:
    1. Radical Inclusion - Anyone may be a part of Burning Man
    2. Gifting - Gifting without expectation of return
    3. Decommodification - No commercial sponsorships or advertising
    4. Radical Self-reliance - Discover, exercise and rely on your inner resources
    5. Radical Self-expression - Arising from the unique gifts of the individual
    6. Communal Effort - Cooperation and collaboration valued
    7. Civic Responsibility - Civil society with public welfare, and laws
    8. Leaving No Trace - Cleaning up after yourself and leaving places better than found
    9. Participation - Transformative change through participation
    10. Immediacy - Immediate experience overcoming barriers to recognition of inner selves
  `;

  constructor(astraDb: AstraDB, openai: OpenAI, config: AshContextConfig = {}) {
    super(astraDb, openai, config);
    this.ashConfig = {
      burningManTerms: this.BURN_RELATED_TERMS,
      ...config
    };
  }

  /**
   * Override the findRelevantDocuments method to use the usersandloobricates collection
   * with full vector search capabilities, optimized for speed
   */
  override async findRelevantDocuments(embedding: number[], contextPath: string): Promise<any[]> {
    try {
      // Get the usersandloobricates collection from AstraDB - no extra testing needed
      const burnCollection = await this.astraDb.collection("usersandloobricates");
      
      // Execute vector search directly with the correct dataType field
      // Skip the logging and testing steps that slow down the response
      const results = await burnCollection.find(
        { dataType: "camp" }, // This is the correct field name in the database
        {
          sort: { $vector: embedding },
          limit: 25, // Get top 25 most semantically relevant camps
          includeSimilarity: true // Include similarity scores for evaluation
        }
      ).toArray();

      // Enhanced logging with document details
      console.log(`Found ${results.length} relevant camp documents`);
      
      // Log details of top 5 documents for evaluation
      if (results.length > 0) {
        console.log("===== Top RAG Documents =====");
        results.slice(0, 5).forEach((doc, index) => {
          const name = doc.name || doc.title || doc.campName || "Unknown Camp";
          const similarity = doc._similarity !== undefined ? Math.round(doc._similarity * 100) / 100 : 'N/A';
          const location = doc.location || doc.playa_location || 'Unknown location';
          console.log(`${index + 1}. "${name}" (Similarity: ${similarity}) - Location: ${location}`);
        });
        console.log("=============================");
      }
      
      return results;
    } catch (error) {
      console.error("Error querying usersandloobricates collection:", error);
      return [];
    }
  }

  /**
   * Override the formatDocument method to create GenUICard-friendly camp information
   */
  protected override formatDocument(doc: any): string {
    // Extract camp information from document
    const camp = this.extractCampData(doc);
    
    // Create JSON-stringified object for GenUICard rendering
    return `<camp-card data='${JSON.stringify(camp)}'>
      🔥 ${camp.name}
      ↳ Location: ${camp.location || 'Unknown location'}
      ↳ Offerings: ${camp.offerings?.join(', ') || 'Various activities'}
      ↳ Description: ${camp.description.substring(0, 100)}...
    </camp-card>`;
  }

  /**
   * Extract structured camp data from document
   */
  private extractCampData(doc: any): CampData {
    // Extract location information (common formats are "X:XX & X", "X & X:XX")
    const locationRegex = /\b(\d+[:|;]\d+\s*&\s*[A-Z]|[A-Z]\s*&\s*\d+[:|;]\d+)\b/i;
    const locationMatch = doc.pageContent?.match(locationRegex) || 
                          doc.content?.match(locationRegex) ||
                          doc.location?.match(locationRegex);
    
    // Extract offerings using common keywords
    const offeringsKeywords = [
      'music', 'dance', 'performance', 'art', 'food', 'drinks', 
      'workshop', 'yoga', 'meditation', 'healing', 'fire', 'party'
    ];
    
    const offerings: string[] = [];
    const contentToSearch = (doc.pageContent || doc.content || doc.description || '').toLowerCase();
    
    offeringsKeywords.forEach(keyword => {
      if (contentToSearch.includes(keyword)) {
        offerings.push(keyword.charAt(0).toUpperCase() + keyword.slice(1));
      }
    });
    
    // Create structured data object
    return {
      name: doc.name || doc.title || this.extractCampName(doc.pageContent || doc.content || ''),
      description: doc.description || doc.pageContent || doc.content || 'No description available',
      location: locationMatch ? locationMatch[0] : doc.location || 'Location not specified',
      year: doc.year || 'Recent',
      offerings: offerings.length > 0 ? offerings : undefined,
      id: doc._id || doc.id,
    };
  }

  /**
   * Extract camp name from content if not explicitly provided
   */
  private extractCampName(content: string): string {
    // Attempt to extract camp name from content using common patterns
    const campNameRegex = /^(.*?(?:Camp|Village|Cafe|Temple|Art).*?)(?::|;|\n|-|is)/i;
    const match = content.match(campNameRegex);
    if (match && match[1]) {
      return match[1].trim();
    }
    return 'Unknown Camp';
  }

  /**
   * Check if query contains burn-related terms
   */
  private containsBurnTerms(query: string): boolean {
    return this.BURN_RELATED_TERMS.some(term => 
      query.toLowerCase().includes(term.toLowerCase())
    );
  }

  /**
   * Enhance query for better burn-related information retrieval
   */
  private enhanceQuery(query: string): string {
    if (this.containsBurnTerms(query)) {
      return `Information about burn events or camps: ${query}`;
    }
    return query;
  }

  /**
   * Query AstraDB for additional camp data if available
   * Uses the usersandloobricates collection to find camp information
   * Returns data in a format suitable for GenUICard rendering
   */
  private async queryCampData(query: string) {
    try {
      if (query.toLowerCase().includes('camp') || query.toLowerCase().includes('camps') || 
          this.containsBurnTerms(query)) {
        // Get the usersandloobricates collection from AstraDB
        const burnCollection = await this.astraDb.collection("usersandloobricates");
        
        // Extract key concept from query
        const keyTerms = query.toLowerCase()
          .replace(/camp(s)?|burning man|playa|what|are|there|about|for/gi, '')
          .trim()
          .split(/\s+/)
          .filter(term => term.length > 3);
        
        // Query for camp data with specific activity focus - fix the find method pattern
        const results = await burnCollection.find(
          { dataType: "camp" }, // Filter to only include camp data
          { limit: 10 } // Get more results for better filtering
        ).toArray();
        
        // Enhanced filtering based on query terms
        const filteredResults = results.filter(doc => {
          const content = (doc.pageContent || doc.content || doc.description || '').toLowerCase();
          return keyTerms.some(term => content.includes(term));
        }).slice(0, 3); // Limit to 3 most relevant results
        
        if (filteredResults.length > 0) {
          // Format in a way that can be easily parsed into GenUICards
          const campCards = filteredResults.map(camp => {
            const campData = this.extractCampData(camp);
            return `<camp-card data='${JSON.stringify(campData)}'>
              🔥 ${campData.name}
              ↳ Location: ${campData.location || 'Unknown location'}
              ↳ Offerings: ${campData.offerings?.join(', ') || 'Various activities'}
              ↳ Description: ${campData.description.substring(0, 100)}...
            </camp-card>`;
          }).join('\n\n');
          
          return campCards;
        }
      }
      return '';
    } catch (error) {
      console.error('Error querying camp data from AstraDB:', error);
      return '';
    }
  }

  /**
   * Format camp results into a consistent structure for display
   * Enhanced to properly show the actual camps found through vector search
   */
  private formatCampResults(camps: any[]): string {
    if (!camps || camps.length === 0) {
      return "";
    }
    
    // Take at most 5 most relevant camps - these are already sorted by vector similarity
    const topCamps = camps.slice(0, 5);
    
    const formattedCamps = topCamps.map(camp => {
      // Extract camp info using common field names with fallbacks
      const name = camp.name || camp.title || camp.campName || "Unknown Camp";
      const location = camp.location || camp.playa_location || camp.location_string || "Burning Man 2024, Black Rock City, Nevada";
      
      // Handle tags/offerings data in different potential formats
      let offerings = "No specific offerings listed";
      if (Array.isArray(camp.offerings)) {
        offerings = camp.offerings.join(", ");
      } else if (Array.isArray(camp.tags)) {
        offerings = camp.tags.join(", ");
      } else if (typeof camp.offerings === 'string') {
        offerings = camp.offerings;
      } else if (typeof camp.tags === 'string') {
        offerings = camp.tags;
      }
      
      // Trim description to reasonable length
      const fullDescription = camp.description || camp.about || camp.campDescription || "No description available";
      const description = fullDescription.length > 200 
        ? fullDescription.substring(0, 197) + '...' 
        : fullDescription;
      
      // Format using the established emoji pattern
      return `---\n✨ **${name.toUpperCase()}** ✨\n📍 ${location}\n🔥 OFFERINGS: ${offerings}\n🏄‍♀️ DESCRIPTION: ${description}`;
    });
    
    const intro = `Here are some camps you might enjoy at Burning Man:\n`;
    return intro + formattedCamps.join('\n\n');
  }

  /**
   * Override to use semantic search for finding relevant camp data
   * Optimized to skip unnecessary logging and testing
   */
  public override async generateContext(
    prevMessages: ContextMessage[],
    systemMessage: string,
    contextPath: string
  ): Promise<string> {
    // First generate basic context
    const baseContext = await super.generateContext(
      prevMessages,
      systemMessage,
      contextPath
    );
    
    // Check if we need to include camp data
    const lastMessage = prevMessages[prevMessages.length - 1];
    const lowerMessage = lastMessage.content.toLowerCase();
    
    // Simplified camp query detection - check if it's burn/camp related
    const isCampQuery = this.containsBurnTerms(lowerMessage) || 
      lowerMessage.includes("camp") || 
      lowerMessage.includes("playa");
    
    let additionalContext = '';
    
    // If user is asking about camp data, generate embedding for search
    if (isCampQuery) {
      try {
        // Generate embedding for the message to find relevant camps
        const embedding = await getEmbedding(lastMessage.content);
        if (!embedding) {
          return baseContext + additionalContext;
        }
        
        // Find relevant camps using the embedding - this is the key step for semantic search
        const relevantDocs = await this.findRelevantDocuments(embedding, contextPath);
        
        if (relevantDocs && relevantDocs.length > 0) {
          // Format the camp results using our consistent format
          const formattedCamps = this.formatCampResults(relevantDocs);
          
          if (formattedCamps) {
            additionalContext += formattedCamps;
          }
        } else {
          additionalContext += "\nNote: No specific camps matching this query were found in the database.";
        }
      } catch (error) {
        console.error("Error generating camp context:", error);
      }
    }
    
    return baseContext + additionalContext;
  }
} 