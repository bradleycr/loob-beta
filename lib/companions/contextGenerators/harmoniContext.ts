import BaseContextGenerator, { BaseContextConfig } from './baseContext';
import type { DbClient as AstraDB } from '../../db/index';
import OpenAI from "openai";

interface HarmoniContextConfig extends BaseContextConfig {
  surveyRelevanceThreshold?: number;
  maxSurveyResults?: number;
  strictResponseMode?: boolean;
}

interface InteractiveElement {
  type: 'survey' | 'loobricate' | 'link' | 'action' | 'choice';
  text: string;
  action: {
    id?: string;
    title?: string;
    modalType?: string;
    url?: string;
    nextState?: string;
    feedback?: string;
  };
  style?: {
    variant: 'primary' | 'secondary' | 'subtle';
    icon?: string;
    animation?: 'fade' | 'slide' | 'expand';
  };
}

interface StructuredResponse {
  text: string;
  interactiveElements?: InteractiveElement[];
  state?: string;
  followUp?: {
    text: string;
    condition: string;
  };
  visualState?: {
    mood: 'calm' | 'excited' | 'focused';
    intensity: number;
    animation?: string;
  };
}

// Define core response templates with progressive disclosure
const CORE_RESPONSES: Record<string, StructuredResponse> = {
  SURVEY_INVITATION: {
    text: "I'd love to help you contribute to research! What interests you most?",
    state: 'initial',
    visualState: {
      mood: 'excited',
      intensity: 0.7,
      animation: 'gentle-pulse'
    },
    interactiveElements: [
      {
        type: 'choice',
        text: '🔬 Active Studies',
        action: {
          nextState: 'show_studies',
          feedback: "Great choice! Here are our current research opportunities..."
        },
        style: {
          variant: 'primary',
          animation: 'slide'
        }
      },
      {
        type: 'choice',
        text: '🧪 Citizen Science',
        action: {
          id: 'psydao',
          title: 'PsyDAO Profile',
          modalType: 'LoobricateProfile',
          feedback: "Perfect! Let me connect you with PsyDAO's citizen science program..."
        },
        style: {
          variant: 'primary',
          animation: 'slide'
        }
      },
      {
        type: 'choice',
        text: '📝 Share Experiences',
        action: {
          nextState: 'show_surveys',
          feedback: "Wonderful! Your experiences can help others. Here are ways to share..."
        },
        style: {
          variant: 'primary',
          animation: 'slide'
        }
      }
    ]
  },
  
  INTEGRATION_GUIDANCE: {
    text: "Closing the loop is a personal thing. What would be most helpful right now?",
    state: 'initial',
    visualState: {
      mood: 'calm',
      intensity: 0.4,
      animation: 'gentle-fade'
    },
    interactiveElements: [
      {
        type: 'choice',
        text: '📔 Journal Templates',
        action: {
          nextState: 'show_templates',
          feedback: "I'll guide you through our integration journaling process..."
        },
        style: {
          variant: 'subtle',
          animation: 'fade'
        }
      },
      {
        type: 'choice',
        text: '👥 Community Support',
        action: {
          id: 'integration-circle',
          title: 'Integration Circle',
          modalType: 'LoobricateProfile',
          feedback: "Let me introduce you to our Integration Circle community..."
        },
        style: {
          variant: 'primary',
          animation: 'expand'
        }
      },
      {
        type: 'choice',
        text: '🧘 Mindfulness Tools',
        action: {
          nextState: 'show_practices',
          feedback: "Here are some mindfulness practices that might help..."
        },
        style: {
          variant: 'subtle',
          animation: 'fade'
        }
      }
    ]
  },
  
  HARM_REDUCTION: {
    text: "Your safety is my priority. How can I assist you?",
    state: 'initial',
    visualState: {
      mood: 'focused',
      intensity: 0.6,
      animation: 'steady-presence'
    },
    interactiveElements: [
      {
        type: 'choice',
        text: '🛡️ Safety Guidelines',
        action: {
          nextState: 'show_guidelines',
          feedback: "Let me share our essential safety protocols..."
        },
        style: {
          variant: 'primary',
          animation: 'expand'
        }
      },
      {
        type: 'choice',
        text: '🤝 Connect with Specialists',
        action: {
          id: 'safety-first',
          title: 'Safety First Community',
          modalType: 'LoobricateProfile',
          feedback: "I'll connect you with our harm reduction specialists..."
        },
        style: {
          variant: 'primary',
          animation: 'slide'
        }
      },
      {
        type: 'choice',
        text: '🆘 Emergency Resources',
        action: {
          nextState: 'show_emergency',
          feedback: "Here are important emergency contacts and resources..."
        },
        style: {
          variant: 'secondary',
          animation: 'fade'
        }
      }
    ]
  }
};

export default class HarmoniContextGenerator extends BaseContextGenerator {
  private harmoniConfig: HarmoniContextConfig;
  private readonly ALLOWED_TOPICS = [
    'harm_reduction',
    'integration',
    'research_participation',
    'community_support',
    'mindfulness',
    'safety_protocols'
  ];

  constructor(astraDb: AstraDB, openai: OpenAI, config: HarmoniContextConfig = {}) {
    // Initialize with Harmoni-specific tags
    super(astraDb, openai, {
      ...config,
      specializedTags: ['vibe', 'experience', 'integration', 'survey', 'study', 'safety', 'mindfulness']
    });
    
    this.harmoniConfig = {
      surveyRelevanceThreshold: 0.75,
      maxSurveyResults: 3,
      strictResponseMode: true,
      ...config
    };
  }

  private validateTopic(topic: string): boolean {
    return this.ALLOWED_TOPICS.includes(topic.toLowerCase());
  }

  private async getStructuredResponse(topic: string): Promise<StructuredResponse> {
    const response = CORE_RESPONSES[topic.toLowerCase()] || { text: '' };
    return response;
  }

  protected formatStructuredDocument(doc: any): StructuredResponse {
    console.log('Formatting document:', { type: doc.dataType, title: doc.title });
    
    if (!doc || !doc.dataType) {
      console.warn('Invalid document format received');
      return { text: '' };
    }

    if (doc.dataType === 'survey' || doc.dataType === 'study') {
      if (!doc.title || !doc.status || doc.status !== 'active') {
        console.warn('Invalid survey document:', { title: doc.title, status: doc.status });
        return { text: '' };
      }

      // Format the survey description with emoji and details
      const emoji = doc.dataType === 'study' ? '🔬' : '📋';
      const duration = doc.duration ? ` (${doc.duration})` : '';
      const compensation = doc.compensation ? ` • ${doc.compensation}` : '';
      
      // Create a more engaging initial response with formatted text
      const formattedResponse: StructuredResponse = {
        text: `${emoji} [${doc.title}]${duration}${compensation}\n${doc.description || ''}`,
        state: 'showing_surveys',
        visualState: {
          mood: 'excited',
          intensity: 0.7,
          animation: 'gentle-pulse'
        },
        interactiveElements: [
          {
            type: 'survey',
            text: doc.title,
            action: {
              id: doc._id || doc.id,
              modalType: 'SurveyModal',
              title: doc.title,
              feedback: `Great choice! Let me tell you more about ${doc.title}...`
            },
            style: {
              variant: 'primary',
              icon: emoji,
              animation: 'slide'
            }
          }
        ]
      };

      return formattedResponse;
    }

    // For other document types, return a basic response
    return {
      text: doc.content || '',
      visualState: {
        mood: 'calm',
        intensity: 0.5
      }
    };
  }

  private async findRelevantSurveys(embedding: number[], contextPath: string) {
    console.log('Finding relevant surveys...');
    const libraryCollection = await this.astraDb.collection("library");
    
    try {
      // First, get all survey documents
    const query = {
        $or: [
          { dataType: 'survey' },
          { dataType: 'study' }
        ]
      };

      console.log('Survey query:', JSON.stringify(query));
      
      const results = await libraryCollection.find(query).toArray();
      console.log(`Found ${results.length} potential surveys/studies`);

      // Filter and validate surveys
      const validSurveys = results.filter(survey => {
        const isValid = survey && 
          survey.title && 
          survey.description &&
          (!survey.expirationDate || new Date(survey.expirationDate) > new Date()) &&
          (!survey.status || survey.status === 'active');
        
        if (!isValid) {
          console.log('Filtered out survey:', {
            id: survey._id || survey.id,
            title: survey.title,
            reason: !survey.title ? 'no title' : 
                   !survey.description ? 'no description' : 
                   survey.expirationDate && new Date(survey.expirationDate) <= new Date() ? 'expired' :
                   survey.status && survey.status !== 'active' ? 'inactive' : 'unknown'
          });
        }
        return isValid;
      });

      console.log(`${validSurveys.length} valid surveys after filtering`);

      // If we have vector embeddings, sort by relevance
      if (embedding && embedding.length > 0) {
        const withScores = await Promise.all(validSurveys.map(async (survey) => {
          if (!survey.$vector) {
            // Generate embedding for survey if not present
            const embeddingResponse = await this.openai.embeddings.create({
              model: process.env.LOOB_EMBEDDING_MODEL || "BAAI/bge-m3",
              input: `${survey.title} ${survey.description}`,
            });
            survey.$vector = embeddingResponse.data[0].embedding;
          }
          
          // Calculate cosine similarity
          const similarity = this.calculateCosineSimilarity(embedding, survey.$vector);
          return { survey, similarity };
        }));

        // Sort by similarity and take top results
        const sortedSurveys = withScores
          .sort((a, b) => b.similarity - a.similarity)
          .filter(item => item.similarity > (this.harmoniConfig.surveyRelevanceThreshold || 0.75))
          .slice(0, this.harmoniConfig.maxSurveyResults || 3)
          .map(item => item.survey);

        console.log(`Returning ${sortedSurveys.length} relevant surveys`);
        return sortedSurveys;
      }

      // If no embedding provided, return all valid surveys up to max limit
      return validSurveys.slice(0, this.harmoniConfig.maxSurveyResults || 3);
    } catch (error) {
      console.error('Error finding surveys:', error);
      return [];
    }
  }

  private calculateCosineSimilarity(vec1: number[], vec2: number[]): number {
    const dotProduct = vec1.reduce((acc, val, i) => acc + val * vec2[i], 0);
    const mag1 = Math.sqrt(vec1.reduce((acc, val) => acc + val * val, 0));
    const mag2 = Math.sqrt(vec2.reduce((acc, val) => acc + val * val, 0));
    return dotProduct / (mag1 * mag2);
  }

  public override async generateContext(latestMessage: string, contextPath: string): Promise<string> {
    try {
      console.log('Generating context for message:', latestMessage);
      
      // Extract main topic from message
      const messageTopic = await this.detectTopic(latestMessage);
      console.log('Detected topic:', messageTopic);
      
      if (!this.validateTopic(messageTopic)) {
        console.warn(`Invalid topic detected: ${messageTopic}`);
        return JSON.stringify({
          text: "I should focus on harm reduction, integration support, or research participation. How can I help you with these areas?",
          interactiveElements: []
        });
      }

      const embedding = await this.generateEmbedding(latestMessage);
      
      // Get structured response based on topic
      const structuredResponse = await this.getStructuredResponse(messageTopic);
      console.log('Base structured response:', structuredResponse);
      
      // Find relevant surveys if appropriate
      if (messageTopic === 'research_participation') {
        console.log('Finding relevant surveys for research participation...');
      const surveys = await this.findRelevantSurveys(embedding, contextPath);
      
      if (surveys && surveys.length > 0) {
          console.log(`Found ${surveys.length} relevant surveys`);
          const surveyResponses = surveys.map(survey => this.formatStructuredDocument(survey));
          
          // Format the combined response with a clear introduction
          const combinedResponse = {
            text: "That's fantastic! Your involvement can truly help advance our understanding in various areas. I have several research opportunities that you might be interested in:\n\n" +
                 surveyResponses.map(r => r.text).join("\n\n"),
            interactiveElements: surveyResponses.flatMap(r => r.interactiveElements || []),
            visualState: {
              mood: 'excited',
              intensity: 0.8,
              animation: 'gentle-pulse'
            }
          };

          console.log('Combined response:', {
            textLength: combinedResponse.text.length,
            numInteractiveElements: combinedResponse.interactiveElements.length
          });

          return JSON.stringify(combinedResponse);
        } else {
          console.log('No relevant surveys found');
          return JSON.stringify(structuredResponse);
        }
      }

      console.log('Returning base structured response');
      return JSON.stringify(structuredResponse);

    } catch (error) {
      console.error("Error in Harmoni context generation:", error);
      return JSON.stringify({
        text: "I should focus on providing clear, factual information about harm reduction, integration support, or research participation. How can I assist you with these areas?",
        interactiveElements: []
      });
    }
  }

  private async detectTopic(message: string): Promise<string> {
    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [{
          role: "system",
          content: `Classify the message into one of these topics only: ${this.ALLOWED_TOPICS.join(', ')}. Respond with only the topic name.`
        }, {
          role: "user",
          content: message
        }],
        temperature: 0.1,
        max_tokens: 10
      });

      return (completion.choices[0]?.message?.content ?? '').trim().toLowerCase();
    } catch (error) {
      console.error("Error detecting topic:", error);
      return 'harm_reduction'; // Default to harm reduction as the safest fallback
    }
  }
} 