require('dotenv').config({ path: './.env.local' });
import { AstraDB } from "@datastax/astra-db-ts";
import OpenAI from 'openai';
import sampleData from './sample_data.json';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

const {
  ASTRA_DB_APPLICATION_TOKEN,
  ASTRA_DB_ENDPOINT,
  ASTRA_DB_NAMESPACE,
} = process.env;

const astraDb = new AstraDB(
  ASTRA_DB_APPLICATION_TOKEN!,
  ASTRA_DB_ENDPOINT!,
  ASTRA_DB_NAMESPACE!
);

interface BaseEntry {
  title: string;
  dataType: string;
  contextPath?: string;
  tags?: string[];
}

interface MemoryEntry extends BaseEntry {
  dataType: 'memory';
  content: string;
}

interface StudyEntry extends BaseEntry {
  dataType: 'study';
  content: string;
  status: 'active' | 'completed' | 'pending';
}

interface UserEntry extends BaseEntry {
  dataType: 'userEntry';
  offeringType: 'venue' | 'gear' | 'talent';
  description: string;
  location: string;
  pseudonym: string;
  email: string;
  phone: string;
  loobricates: string[];
}

type LibraryEntry = MemoryEntry | StudyEntry | UserEntry;

const createLibraryCollection = async (): Promise<void> => {
  try {
    // First check if collection exists and its configuration
    try {
      const collection = await astraDb.collection('library');
      console.log('Library collection exists, proceeding with population');
      return;
    } catch (e) {
      // Collection doesn't exist, create it
      const res = await astraDb.createCollection('library', {
        vector: {
          dimension: 1536,
          metric: 'cosine'
        }
      });
      console.log('Library collection created successfully:', res);
    }
  } catch (error: any) {
    console.error('Error with library collection:', error);
    throw error;
  }
};

const getEntryText = (entry: LibraryEntry): string => {
  switch (entry.dataType) {
    case 'memory':
    case 'study':
      return entry.content;
    case 'userEntry':
      return entry.description;
  }
};

const insertEntry = async (entry: LibraryEntry): Promise<void> => {
  const collection = await astraDb.collection('library');

  const existingEntry = await collection.findOne({ title: entry.title });
  if (existingEntry) {
    console.log(`Duplicate entry found for title: "${entry.title}". Skipping.`);
    return;
  }

  try {
    console.log(`Generating embedding for title: "${entry.title}"`);
    const response = await openai.embeddings.create({
      input: getEntryText(entry),
      model: 'text-embedding-ada-002',
    });

    const embedding = response.data[0]?.embedding || null;
    if (!embedding) {
      console.error(`Failed to generate embedding for title: "${entry.title}"`);
      return;
    }

    console.log(`Got embedding with ${embedding.length} dimensions`);

    const document = {
      document_id: `${entry.title}-${Date.now()}`,
      $vector: embedding,
      ...entry,
      createdAt: new Date().toISOString(),
    };

    console.log(`Attempting to insert document for "${entry.title}"`);
    await collection.insertOne(document);
    console.log(`Successfully inserted entry for title: "${entry.title}"`);
  } catch (error) {
    console.error(`Error inserting entry for title: "${entry.title}"`, error);
    if (error.errors?.[0]?.message) {
      console.error('Detailed error:', error.errors[0].message);
    }
  }
};

const populateLibrary = async (): Promise<void> => {
  console.log('Starting library population...');
  const collection = await astraDb.collection('library');

  for (const entry of sampleData) {
    const existingEntry = await collection.findOne({ title: entry.title });
    if (existingEntry) {
      console.log(`Duplicate entry found for title: "${entry.title}". Skipping.`);
      continue;
    }
    await insertEntry(entry as LibraryEntry);
  }

  console.log('Library population complete.');
};

const initializeLibrary = async (): Promise<void> => {
  console.log('Initializing library...');
  await createLibraryCollection();
  await populateLibrary();
};

// Run the script
initializeLibrary().catch((error) => {
  console.error('Error initializing library:', error);
});
