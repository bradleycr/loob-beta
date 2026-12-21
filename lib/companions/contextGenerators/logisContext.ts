import BaseContextGenerator, { BaseContextConfig } from './baseContext';
import type { DbClient as AstraDB } from '../../db/index';
import OpenAI from "openai";

interface LogisContextConfig extends BaseContextConfig {
  resourceRelevanceThreshold?: number;
  maxResourceResults?: number;
}

export default class LogisContextGenerator extends BaseContextGenerator {
  private logisConfig: LogisContextConfig;

  constructor(astraDb: AstraDB, openai: OpenAI, config: LogisContextConfig = {}) {
    // Initialize with Logis-specific tags
    super(astraDb, openai, {
      ...config,
      specializedTags: ['event', 'resource', 'logistics', 'planning', 'budget']
    });
    
    this.logisConfig = {
      resourceRelevanceThreshold: 0.75,
      maxResourceResults: 5,
      ...config
    };
  }

  protected override formatDocument(doc: any): string {
    if (doc.dataType === 'event') {
      return `
        Event: ${doc.title}
        Type: ${doc.eventType || 'Not specified'}
        Date: ${doc.date || 'TBD'}
        Location: ${doc.location || 'TBD'}
        Capacity: ${doc.capacity || 'Not specified'}
        Resources Required: ${doc.requiredResources?.join(', ') || 'None specified'}
        Budget: ${doc.budget || 'Not specified'}
        Status: ${doc.status || 'Planning'}
      `.trim();
    }

    if (doc.dataType === 'resource') {
      return `
        Resource: ${doc.title}
        Type: ${doc.resourceType || 'Not specified'}
        Availability: ${doc.availability || 'Unknown'}
        Quantity: ${doc.quantity || 'Not specified'}
        Location: ${doc.location || 'Not specified'}
        Cost: ${doc.cost || 'Not specified'}
        Notes: ${doc.notes || 'No additional notes'}
      `.trim();
    }

    // Fallback to base formatting for other document types
    return super.formatDocument(doc);
  }

  private async findRelevantResources(embedding: number[], contextPath: string) {
    const messagesCollection = await this.astraDb.collection("messages");
    
    const query = {
      contextPath,
      dataType: { $in: ['resource', 'event'] },
      status: { $in: ['active', 'available', 'planning'] }
    };

    return await messagesCollection.find(query, {
      sort: { $vector: embedding },
      limit: this.logisConfig.maxResourceResults
    }).toArray();
  }

  public override async generateContext(latestMessage: string, contextPath: string): Promise<string> {
    try {
      const embedding = await this.generateEmbedding(latestMessage);
      
      // Get general context
      const generalContext = await super.generateContext(latestMessage, contextPath);
      
      // Find relevant resources and events
      const resources = await this.findRelevantResources(embedding, contextPath);
      
      if (resources && resources.length > 0) {
        const resourceContext = resources.map(resource => this.formatDocument(resource)).join("\n\n");
        return `${generalContext}\n\nRelevant Resources & Events:\n${resourceContext}`;
      }

      return generalContext;

    } catch (error) {
      console.error("Error in Logis context generation:", error);
      return "Error retrieving Logis's context information. Please try again later.";
    }
  }
} 