import { NextResponse } from 'next/server';
import { AstraDB } from "@datastax/astra-db-ts";
import { generateEmbeddingsWithFallback } from '../chat/route';
import AshContextGenerator from '@/lib/companions/contextGenerators/ashContext';
import OpenAI from 'openai';

// Initialize OpenAI and AstraDB
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN || '',
  process.env.ASTRA_DB_ENDPOINT || '',
  process.env.ASTRA_DB_NAMESPACE || ''
);

/**
 * Calculate the relevance score based on keyword matches and semantic similarity
 */
function calculateRelevanceScore(
  doc: any, 
  queryTerms: string[], 
  similarity: number
): { score: number; matchedTerms: string[] } {
  const content = (doc.description || doc.content || doc.pageContent || '').toLowerCase();
  const name = (doc.name || doc.title || '').toLowerCase();
  
  // Find exact matches
  const matchedTerms = queryTerms.filter(term => 
    content.includes(term) || name.includes(term)
  );
  
  // Calculate lexical match score (exact term matches)
  const lexicalScore = matchedTerms.length / Math.max(1, queryTerms.length);
  
  // Calculate term density (how concentrated the matches are)
  let densityScore = 0;
  if (matchedTerms.length > 1) {
    // Check how close terms appear to each other
    const firstOccurrences = matchedTerms.map(term => content.indexOf(term)).filter(pos => pos >= 0);
    if (firstOccurrences.length > 1) {
      const maxDistance = content.length;
      const avgDistance = firstOccurrences.reduce((sum, pos, i, arr) => {
        if (i === 0) return sum;
        return sum + Math.abs(pos - arr[i-1]);
      }, 0) / (firstOccurrences.length - 1);
      
      // Normalize: closer terms = higher score
      densityScore = 1 - (avgDistance / maxDistance);
    }
  }
  
  // Combine scores: 40% semantic similarity, 40% lexical match, 20% term density
  const score = (0.4 * similarity) + (0.4 * lexicalScore) + (0.2 * densityScore);
  
  return { 
    score: Math.round(score * 100) / 100,
    matchedTerms 
  };
}

// Support GET requests to let you test directly in the browser
export async function GET(req: Request) {
  try {
    // Parse query parameters from URL
    const url = new URL(req.url);
    const query = url.searchParams.get('query');
    const collection = url.searchParams.get('collection') || 'usersandloobricates';
    const limit = parseInt(url.searchParams.get('limit') || '10');
    
    // Default filter is for camps
    const filter = { dataType: "camp" };
    
    // Validate required fields
    if (!query) {
      return NextResponse.json({ 
        error: 'Missing query parameter', 
        usage: '/api/rag-evaluation?query=your+search+query&collection=usersandloobricates&limit=10' 
      }, { status: 400 });
    }
    
    // Proceed with evaluation
    return await evaluateRagQuery(query, collection, filter, limit);
  } catch (error) {
    console.error('RAG evaluation error (GET):', error);
    return NextResponse.json({ error: 'Error processing RAG evaluation' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // Parse the request
    const { query, collection = "usersandloobricates", filter = { dataType: "camp" }, limit = 10 } = await req.json();
    
    // Validate required fields
    if (!query || typeof query !== 'string') {
      return NextResponse.json({ 
        error: 'Missing or invalid query parameter',
        usage: 'POST with body: { "query": "your search query", "collection": "usersandloobricates", "filter": {"dataType": "camp"}, "limit": 10 }'
      }, { status: 400 });
    }
    
    // Proceed with evaluation
    return await evaluateRagQuery(query, collection, filter, limit);
  } catch (error) {
    console.error('RAG evaluation error (POST):', error);
    return NextResponse.json({ error: 'Error processing RAG evaluation' }, { status: 500 });
  }
}

// Shared evaluation function for both GET and POST
async function evaluateRagQuery(query: string, collection: string, filter: any, limit: number) {
  console.log(`[RAG Evaluation] Testing query: "${query}"`);
  console.log(`[RAG Evaluation] Collection: ${collection}, Filter:`, filter);
  
  // Extract significant terms from the query
  const queryTerms = query.toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter(term => term.length > 3 && !['what', 'where', 'when', 'which', 'with', 'that', 'this', 'have', 'from', 'about', 'find'].includes(term));
  
  console.log(`[RAG Evaluation] Extracted ${queryTerms.length} significant terms:`, queryTerms);
  
  // Generate embedding for the query
  console.log(`[RAG Evaluation] Generating embedding...`);
  const embedding = await generateEmbeddingsWithFallback(query);
  
  // Measure time for vector search
  const startTime = Date.now();
  
  // Perform the vector search
  const dbCollection = await astraDb.collection(collection);
  const results = await dbCollection.find(
    filter,
    {
      sort: { $vector: embedding },
      limit: limit,
      includeSimilarity: true
    }
  ).toArray();
  
  const searchTime = Date.now() - startTime;
  console.log(`[RAG Evaluation] Vector search completed in ${searchTime}ms, found ${results.length} documents`);
  
  // Evaluate the results
  const evaluatedResults = results.map(doc => {
    const name = doc.name || doc.title || doc.campName || 'Unknown';
    const similarity = doc._similarity !== undefined ? doc._similarity : 0;
    const { score, matchedTerms } = calculateRelevanceScore(doc, queryTerms, similarity);
    
    return {
      name,
      similarity: Math.round(similarity * 100) / 100,
      relevanceScore: score,
      matchedTerms,
      location: doc.location || doc.playa_location || 'Unknown location',
      description: (doc.description || doc.content || doc.pageContent || '').substring(0, 150) + '...',
      id: doc._id || doc.id
    };
  });
  
  // Sort by combined relevance score
  evaluatedResults.sort((a, b) => b.relevanceScore - a.relevanceScore);
  
  // Compare results to pure keyword match to test vector quality
  console.log(`[RAG Evaluation] Calculating keyword-only match for comparison...`);
  let keywordResults: any[] = [];
  
  if (queryTerms.length > 0) {
    try {
      // Create regex matches from terms for direct text search (simple approach)
      const regexPatterns = queryTerms.map(term => new RegExp(term, 'i'));
      
      // Get a larger sample for keyword search since we'll filter down
      const allResults = await dbCollection.find(filter, { limit: 50 }).toArray();
      
      // Filter by keyword matches
      keywordResults = allResults.filter(doc => {
        const content = (doc.description || doc.content || doc.pageContent || '').toLowerCase();
        const name = (doc.name || doc.title || '').toLowerCase();
        // Check if at least one term matches
        return regexPatterns.some(pattern => 
          pattern.test(content) || pattern.test(name)
        );
      }).slice(0, limit);
      
      console.log(`[RAG Evaluation] Found ${keywordResults.length} documents by keyword match`);
    } catch (error) {
      console.error('Error in keyword search:', error);
    }
  }
  
  // Find overlap between vector results and keyword results
  const vectorResultIds = new Set(evaluatedResults.map(r => r.id));
  const keywordResultIds = new Set(keywordResults.map(r => r._id || r.id));
  
  const overlappingIds = [...vectorResultIds].filter(id => keywordResultIds.has(id));
  
  // Generate evaluation metrics
  const metrics = {
    totalVectorResults: results.length,
    totalKeywordResults: keywordResults.length,
    overlappingResults: overlappingIds.length,
    vectorSearchTime: searchTime,
    meanSimilarity: results.length > 0 
      ? Math.round((results.reduce((sum, doc) => sum + (doc._similarity || 0), 0) / results.length) * 100) / 100
      : 0,
    queryTermCount: queryTerms.length,
    topResultsMatchQueryTerms: evaluatedResults.slice(0, 3).every(r => r.matchedTerms.length > 0)
  };
  
  return NextResponse.json({
    query,
    metrics,
    results: evaluatedResults,
    keywordResultsCount: keywordResults.length,
    overlappingResults: overlappingIds.length
  });
} 