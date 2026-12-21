import BaseContextGenerator, { BaseContextConfig } from './baseContext';
import type { DbClient as AstraDB } from '../../db/index';
import OpenAI from "openai";

interface NexusContextConfig extends BaseContextConfig {
  networkRelevanceThreshold?: number;
  maxConnectionResults?: number;
}

export default class NexusContextGenerator extends BaseContextGenerator {
  private nexusConfig: NexusContextConfig;

  constructor(astraDb: AstraDB, openai: OpenAI, config: NexusContextConfig = {}) {
    // Initialize with Nexus-specific tags
    super(astraDb, openai, {
      ...config,
      specializedTags: ['community', 'network', 'collaboration', 'sharing', 'connection']
    });
    
    this.nexusConfig = {
      networkRelevanceThreshold: 0.75,
      maxConnectionResults: 5,
      ...config
    };
  }

  protected override formatDocument(doc: any): string {
    if (doc.dataType === 'community') {
      return `
        Community: ${doc.title}
        Type: ${doc.communityType || 'Not specified'}
        Focus: ${doc.focus || 'General'}
        Size: ${doc.size || 'Not specified'}
        Location: ${doc.location || 'Various'}
        Resources Available: ${doc.availableResources?.join(', ') || 'None specified'}
        Connection Method: ${doc.connectionMethod || 'Direct contact'}
      `.trim();
    }

    if (doc.dataType === 'collaboration') {
      return `
        Collaboration: ${doc.title}
        Type: ${doc.collaborationType || 'Not specified'}
        Status: ${doc.status || 'Active'}
        Participants: ${doc.participants || 'Open'}
        Resources Needed: ${doc.resourcesNeeded?.join(', ') || 'None specified'}
        Timeline: ${doc.timeline || 'Ongoing'}
        Contact: ${doc.contactInfo || 'Not provided'}
      `.trim();
    }

    if (doc.dataType === 'network') {
      return `
        Network: ${doc.title}
        Focus Area: ${doc.focusArea || 'Not specified'}
        Members: ${doc.memberCount || 'Unknown'} members
        Active Projects: ${doc.activeProjects?.join(', ') || 'None listed'}
        Resources: ${doc.sharedResources?.join(', ') || 'None listed'}
        Join Status: ${doc.joinStatus || 'Open'}
      `.trim();
    }

    // Fallback to base formatting for other document types
    return super.formatDocument(doc);
  }

  private async findRelevantConnections(embedding: number[], contextPath: string) {
    const messagesCollection = await this.astraDb.collection("messages");
    
    const query = {
      contextPath,
      dataType: { $in: ['community', 'collaboration', 'network'] },
      status: 'active'
    };

    return await messagesCollection.find(query, {
      sort: { $vector: embedding },
      limit: this.nexusConfig.maxConnectionResults
    }).toArray();
  }

  public override async generateContext(latestMessage: string, contextPath: string): Promise<string> {
    try {
      const embedding = await this.generateEmbedding(latestMessage);
      
      // Get general context
      const generalContext = await super.generateContext(latestMessage, contextPath);
      
      // Find relevant connections
      const connections = await this.findRelevantConnections(embedding, contextPath);
      
      if (connections && connections.length > 0) {
        const connectionContext = connections.map(connection => this.formatDocument(connection)).join("\n\n");
        return `${generalContext}\n\nRelevant Communities & Collaborations:\n${connectionContext}`;
      }

      return generalContext;

    } catch (error) {
      console.error("Error in Nexus context generation:", error);
      return "Error retrieving Nexus's context information. Please try again later.";
    }
  }
} 