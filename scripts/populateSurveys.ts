import { AstraDB } from "@datastax/astra-db-ts";
import OpenAI from "openai";

// Initialize OpenAI and AstraDB
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN,
  process.env.ASTRA_DB_ENDPOINT,
  process.env.ASTRA_DB_NAMESPACE
);

interface Survey {
  id: string;
  title: string;
  description: string;
  institution: string;
  studyType: string;
  status: 'active' | 'inactive' | 'completed';
  tags: string[];
  compensation: string;
  duration: string;
  surveyUrl?: string;
  createdAt: Date;
  updatedAt: Date;
  expiresAt?: Date;
  dataType: 'survey' | 'study';
}

const mockSurveys: Survey[] = [
  {
    id: 'psydao-integration-1',
    title: 'PsyDAO Integration Practices Study',
    description: 'Help us understand the effectiveness of different integration practices and harm reduction techniques in various settings. Your insights will contribute to developing better support systems for the psychedelic community.',
    institution: 'PsyDAO Research Division',
    studyType: 'qualitative',
    status: 'active',
    tags: ['integration', 'harm-reduction', 'community', 'practices'],
    compensation: '50 LOOB tokens',
    duration: '15-20 minutes',
    surveyUrl: 'https://psydao.org/surveys/integration-practices',
    createdAt: new Date(),
    updatedAt: new Date(),
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days from now
    dataType: 'survey'
  },
  {
    id: 'psydao-kit-feedback',
    title: 'Trip Kit Effectiveness Survey',
    description: 'Share your experiences with PsyDAO trip kits to help improve harm reduction tools and practices. Your feedback will directly influence the next generation of harm reduction equipment.',
    institution: 'PsyDAO Safety Committee',
    studyType: 'mixed-methods',
    status: 'active',
    tags: ['harm-reduction', 'equipment', 'safety', 'feedback'],
    compensation: '30 LOOB tokens',
    duration: '10-15 minutes',
    surveyUrl: 'https://psydao.org/surveys/trip-kit-feedback',
    createdAt: new Date(),
    updatedAt: new Date(),
    expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000), // 60 days from now
    dataType: 'survey'
  },
  {
    id: 'community-wellbeing',
    title: 'Community Wellbeing Assessment',
    description: 'Contribute to our ongoing study of community health and support systems within psychedelic spaces. This research aims to identify key factors in building resilient and supportive communities.',
    institution: 'PsyDAO & Berlin Institute for Consciousness Research',
    studyType: 'longitudinal',
    status: 'active',
    tags: ['community', 'wellbeing', 'support-systems', 'research'],
    compensation: '75 LOOB tokens',
    duration: '20-25 minutes',
    surveyUrl: 'https://psydao.org/surveys/community-wellbeing',
    createdAt: new Date(),
    updatedAt: new Date(),
    expiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000), // 180 days from now
    dataType: 'study'
  },
  {
    id: 'mindfulness-integration',
    title: 'Mindfulness in Integration Study',
    description: 'Explore the role of mindfulness practices in psychedelic integration. This study examines how different mindfulness techniques can enhance the integration process.',
    institution: 'Berlin Institute for Consciousness Research',
    studyType: 'experimental',
    status: 'active',
    tags: ['mindfulness', 'integration', 'practices', 'research'],
    compensation: '60 LOOB tokens',
    duration: '25-30 minutes',
    surveyUrl: 'https://bicr.org/surveys/mindfulness-integration',
    createdAt: new Date(),
    updatedAt: new Date(),
    expiresAt: new Date(Date.now() + 120 * 24 * 60 * 60 * 1000), // 120 days from now
    dataType: 'study'
  },
  {
    id: 'harm-reduction-practices',
    title: 'Harm Reduction Best Practices Survey',
    description: 'Help us identify and document effective harm reduction practices in different settings. Your experience and insights will contribute to developing comprehensive safety guidelines.',
    institution: 'PsyDAO Safety Committee',
    studyType: 'qualitative',
    status: 'active',
    tags: ['harm-reduction', 'safety', 'guidelines', 'practices'],
    compensation: '45 LOOB tokens',
    duration: '15-20 minutes',
    surveyUrl: 'https://psydao.org/surveys/harm-reduction-practices',
    createdAt: new Date(),
    updatedAt: new Date(),
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days from now
    dataType: 'survey'
  }
];

async function populateSurveys() {
  console.log('Starting survey population...');
  
  try {
    // Get the library collection
    const libraryCollection = await astraDb.collection('library');
    console.log('Connected to library collection');

    // Process each survey
    for (const survey of mockSurveys) {
      console.log(`Processing survey: ${survey.title}`);

      try {
        // Generate embedding for the survey
        const embeddingResponse = await openai.embeddings.create({
          model: process.env.LOOB_EMBEDDING_MODEL || "BAAI/bge-m3",
          input: `${survey.title} ${survey.description}`,
        });

        // Add the embedding to the survey data
        const surveyWithEmbedding = {
          ...survey,
          $vector: embeddingResponse.data[0].embedding
        };

        // Check if survey already exists
        const existingSurvey = await libraryCollection.findOne({ id: survey.id });

        if (existingSurvey) {
          console.log(`Survey ${survey.id} already exists, updating...`);
          await libraryCollection.updateOne(
            { id: survey.id },
            surveyWithEmbedding
          );
        } else {
          console.log(`Adding new survey: ${survey.id}`);
          await libraryCollection.insertOne(surveyWithEmbedding);
        }

        console.log(`Successfully processed survey: ${survey.title}`);
      } catch (error) {
        console.error(`Error processing survey ${survey.title}:`, error);
      }
    }

    console.log('Survey population complete!');
  } catch (error) {
    console.error('Error in survey population:', error);
  }
}

// Run the population script
populateSurveys()
  .then(() => {
    console.log('Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Script failed:', error);
    process.exit(1);
  }); 