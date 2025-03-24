import { NextResponse } from 'next/server';
import { AstraDB } from "@datastax/astra-db-ts";
import { generateEmbeddingsWithFallback } from '../chat/route';

// Initialize AstraDB
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN || '',
  process.env.ASTRA_DB_ENDPOINT || '',
  process.env.ASTRA_DB_NAMESPACE || ''
);

export async function GET(req: Request) {
  try {
    // Parse query parameters from URL
    const url = new URL(req.url);
    const query = url.searchParams.get('query');
    const collection = url.searchParams.get('collection') || 'usersandloobricates';
    const limitParam = url.searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam) : 5;
    
    // Validate required fields
    if (!query) {
      return NextResponse.json({ 
        error: 'Missing query parameter',
        usage: '/api/rag-test?query=your+search+query',
        example: '/api/rag-test?query=camps+with+yoga'
      }, { status: 400 });
    }
    
    console.log(`[RAG-Test] Testing query: "${query}"`);
    console.log(`[RAG-Test] Collection: ${collection}, Limit: ${limit}`);
    
    // Generate embedding for the query
    console.log(`[RAG-Test] Generating embedding...`);
    const startTime = Date.now();
    const embedding = await generateEmbeddingsWithFallback(query);
    const embedTime = Date.now() - startTime;
    
    // Extract key terms for comparison
    const keyTerms = query.toLowerCase()
      .replace(/[^\w\s]/g, '')
      .split(/\s+/)
      .filter(term => term.length > 3 && !['what', 'where', 'when', 'which', 'with', 'that', 'this', 'have', 'from', 'about', 'find'].includes(term));
    
    // Perform the vector search
    const dbCollection = await astraDb.collection(collection);
    console.log(`[RAG-Test] Collection ready, executing vector search with includeSimilarity enabled`);
    
    const searchStartTime = Date.now();
    const results = await dbCollection.find(
      { dataType: "camp" },
      {
        sort: { $vector: embedding },
        limit: limit,
        includeSimilarity: true  // This is critical for getting similarity scores
      }
    ).toArray();
    const searchTime = Date.now() - searchStartTime;
    
    // Debug: Log first result if available
    if (results.length > 0) {
      console.log(`[RAG-Test] First result sample:`, {
        _id: results[0]._id,
        _similarity: results[0]._similarity,
        keys: Object.keys(results[0])
      });
    }
    
    // Check if similarity scores are missing
    const hasMissingSimilarity = results.length > 0 && 
      results.some(doc => typeof doc._similarity !== 'number');
    
    if (hasMissingSimilarity) {
      console.warn(`[RAG-Test] Warning: Some similarity scores are missing from results`);
    }
    
    // Format results
    const formattedResults = results.map(doc => {
      const name = doc.name || doc.title || doc.campName || "Unknown";
      
      // Better handling of similarity values
      let similarity = null;
      if (typeof doc._similarity === 'number') {
        similarity = Math.round(doc._similarity * 100) / 100;
      }
      
      const content = (doc.description || doc.content || doc.pageContent || '').toLowerCase();
      const docName = (doc.name || doc.title || '').toLowerCase();
      
      // Find term matches
      const matchedTerms = keyTerms.filter(term => 
        content.includes(term) || docName.includes(term)
      );
      
      return {
        name,
        similarity,
        similarity_available: typeof doc._similarity === 'number',
        location: doc.location || doc.playa_location || 'Unknown location',
        description: (doc.description || doc.content || doc.pageContent || '').substring(0, 150) + '...',
        matched_terms: matchedTerms
      };
    });
    
    // Return response
    return NextResponse.json({
      query,
      timing: {
        embedding_ms: embedTime,
        search_ms: searchTime,
        total_ms: embedTime + searchTime
      },
      key_terms: keyTerms,
      issues: hasMissingSimilarity ? ["similarity_scores_missing"] : [],
      results: formattedResults
    });
    
  } catch (error) {
    console.error('[RAG-Test] Error:', error);
    return NextResponse.json({ 
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
} 