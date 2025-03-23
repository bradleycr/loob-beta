import { getSupabase } from '@/lib/supabase';
import { Message } from '@/types/chat';
import { AstraDB } from '@datastax/astra-db-ts';
import { createClient } from '@supabase/supabase-js';
import { ConversationalRetrievalQAChain } from 'langchain/chains';
import { OpenAIEmbeddings } from 'langchain/embeddings/openai';
import { OpenAI } from 'langchain/llms/openai';
import { AstraDBVectorStore } from 'langchain/vectorstores/astradb';

// Environment variables for AstraDB
const ASTRA_DB_ID = process.env.ASTRA_DB_ID || '';
const ASTRA_DB_REGION = process.env.ASTRA_DB_REGION || '';
const ASTRA_DB_APPLICATION_TOKEN = process.env.ASTRA_DB_APPLICATION_TOKEN || '';
const ASTRA_DB_NAMESPACE = process.env.ASTRA_DB_NAMESPACE || '';

/**
 * Context generator for Ash - Burning Man and burn event companion
 * Specializes in accessing the usersandloobricates collection for burn camp information
 */
export async function generateAshContext(
  userQuestion: string,
  chatHistory: Message[] = [],
  embeddings?: OpenAIEmbeddings
): Promise<string> {
  try {
    // Initialize AstraDB client
    const astraDb = new AstraDB(
      ASTRA_DB_ID,
      ASTRA_DB_REGION,
      ASTRA_DB_APPLICATION_TOKEN,
      ASTRA_DB_NAMESPACE
    );

    // Create an OpenAI embeddings instance if not provided
    if (!embeddings) {
      embeddings = new OpenAIEmbeddings({
        openAIApiKey: process.env.OPENAI_API_KEY,
      });
    }

    // Connect to the usersandloobricates collection specifically for camp information
    const vectorStore = await AstraDBVectorStore.fromExistingIndex(embeddings, {
      collection: 'usersandloobricates', // Use this collection instead of 'library'
      astraDb,
    });

    // Create a question-answering chain
    const model = new OpenAI({
      openAIApiKey: process.env.OPENAI_API_KEY,
      temperature: 0,
      modelName: 'gpt-3.5-turbo',
    });

    // Format the chat history for better context
    const formattedChatHistory = chatHistory
      .map((msg) => `${msg.role === 'user' ? 'Human' : 'Assistant'}: ${msg.content}`)
      .join('\n');

    // Build a query that specifically focuses on burn events and camps
    const burnRelatedTerms = [
      'burning man', 'burn', 'black rock city', 'playa', 'camp', 'burner', 'art', 
      'principles', 'regional', 'temple', 'the man', 'dust', 'esplanade', 'camp placement'
    ];
    
    // Check if the query contains burn-related terms
    const containsBurnTerms = burnRelatedTerms.some(term => 
      userQuestion.toLowerCase().includes(term.toLowerCase())
    );
    
    // Enhance the query for better camp information retrieval if burn-related
    let enhancedQuery = userQuestion;
    if (containsBurnTerms) {
      enhancedQuery = `Information about burn events or camps: ${userQuestion}`;
    }

    // Perform vector search for relevant documents
    const relevantDocs = await vectorStore.similaritySearch(enhancedQuery, 5);

    // Extract and format the content from the documents
    const campContexts = relevantDocs.map((doc) => doc.pageContent).join('\n\n');

    // Special handler for camp-specific inquiries
    if (userQuestion.toLowerCase().includes('camp') || userQuestion.toLowerCase().includes('camps')) {
      // Special handling for camp search - query Supabase if needed
      try {
        const supabase = getSupabase();
        // Check if there's specific camp data available in Supabase
        const { data: campData, error } = await supabase
          .from('burn_camps')
          .select('*')
          .textSearch('name', userQuestion.replace('camp', '').trim())
          .limit(3);

        if (!error && campData && campData.length > 0) {
          const formattedCampData = campData.map(camp => 
            `${camp.name}: ${camp.description || 'No description available'}`
          ).join('\n\n');
          
          // Append Supabase camp data to our context
          return `
          Ash has access to the following Burning Man camp information relevant to the user's query:

          ## Recent Chat History:
          ${formattedChatHistory}

          ## Camp Information from AstraDB:
          ${campContexts}

          ## Additional Camp Details from Database:
          ${formattedCampData}

          Remember to provide helpful navigation, safety tips, and clear information about the camps while maintaining your dusty, playful personality as Ash. Refer to the ten principles when relevant.
          `;
        }
      } catch (error) {
        console.error('Error querying camp data from Supabase:', error);
      }
    }

    // Prepare general burn-related context
    const burnPrinciples = `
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

    // Build the final context for Ash
    return `
    Ash has access to the following Burning Man and burn event information relevant to the user's query:

    ## Recent Chat History:
    ${formattedChatHistory}

    ## Burn Information from AstraDB:
    ${campContexts}

    ## Burn Principles and Culture:
    ${burnPrinciples}

    Remember to provide helpful navigation, survival tips, and clear information about burns while maintaining your dusty, playful personality as Ash. Refer to the ten principles when relevant.
    `;
  } catch (error) {
    console.error('Error generating context for Ash:', error);
    return `
    I'm unable to access the burn information database at the moment. 
    
    As Ash, I should still try to help with burn-related questions using my general knowledge about Burning Man, regional burns, and burn culture.
    
    Remember to maintain my dusty, playful personality, refer to the ten principles when relevant, and provide helpful guidance even without specific camp data.
    `;
  }
}

export default generateAshContext; 