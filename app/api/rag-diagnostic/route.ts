import { NextResponse } from 'next/server';
import { AstraDB } from "@datastax/astra-db-ts";
import { generateEmbeddingsWithFallback } from '../chat/route';
import OpenAI from 'openai';

// Initialize OpenAI and AstraDB
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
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
    const filterString = url.searchParams.get('filter') || '{"dataType":"camp"}';
    const limit = parseInt(url.searchParams.get('limit') || '10');
    
    // If no query provided, return the diagnostic interface
    if (!query) {
      return new Response(
        generateHtmlInterface(),
        { 
          status: 200,
          headers: {
            'Content-Type': 'text/html',
          }
        }
      );
    }
    
    // Parse filter JSON (or use default if invalid)
    let filter;
    try {
      filter = JSON.parse(filterString);
    } catch (e) {
      filter = { dataType: "camp" };
    }
    
    // Start building HTML output
    let html = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>RAG Diagnostic: ${query}</title>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        body {
          font-family: system-ui, -apple-system, sans-serif;
          background-color: #111;
          color: #eee;
          line-height: 1.5;
          padding: 20px;
          max-width: 1200px;
          margin: 0 auto;
        }
        h1, h2, h3 { color: #fff; }
        .card {
          background-color: #222;
          border-radius: 8px;
          padding: 20px;
          margin-bottom: 20px;
          box-shadow: 0 4px 6px rgba(0, 0, 0, 0.2);
        }
        .stats {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
          gap: 10px;
          margin-bottom: 20px;
        }
        .stat-card {
          background-color: #333;
          padding: 16px;
          border-radius: 8px;
        }
        .stat-value {
          font-size: 24px;
          font-weight: bold;
          margin: 8px 0;
        }
        .doc-card {
          background-color: #333;
          padding: 16px;
          border-radius: 8px;
          margin-bottom: 10px;
        }
        .score {
          display: inline-block;
          padding: 4px 8px;
          border-radius: 4px;
          margin-right: 8px;
          font-size: 14px;
        }
        .similarity {
          background-color: rgba(59, 130, 246, 0.2);
          color: #93c5fd;
        }
        .similarity.missing {
          background-color: rgba(220, 38, 38, 0.2);
          color: #fca5a5;
        }
        .terms {
          display: inline-block;
          padding: 2px 6px;
          border-radius: 4px;
          margin: 2px;
          font-size: 12px;
          background-color: rgba(139, 92, 246, 0.2);
          color: #c4b5fd;
        }
        .query-form {
          margin-bottom: 20px;
        }
        input[type="text"], textarea {
          background-color: #333;
          border: 1px solid #444;
          padding: 8px 12px;
          border-radius: 4px;
          color: #eee;
          width: 100%;
          margin: 4px 0 12px 0;
        }
        button {
          background-color: #3b82f6;
          color: white;
          padding: 8px 16px;
          border: none;
          border-radius: 4px;
          cursor: pointer;
        }
        button:hover {
          background-color: #2563eb;
        }
        .location {
          color: #aaa;
          font-size: 14px;
        }
        .description {
          margin-top: 8px;
          color: #bbb;
        }
        details {
          margin-top: 10px;
          padding: 8px;
          background-color: rgba(0, 0, 0, 0.2);
          border-radius: 4px;
        }
        summary {
          cursor: pointer;
          color: #888;
        }
        .debug-info {
          margin-top: 5px;
          font-size: 12px;
          color: #777;
          padding: 8px;
          background-color: rgba(0, 0, 0, 0.2);
          border-radius: 4px;
        }
        .warning-box {
          background-color: rgba(220, 38, 38, 0.2);
          border: 1px solid rgba(220, 38, 38, 0.3);
          color: #fca5a5;
          padding: 12px;
          border-radius: 4px;
          margin-bottom: 16px;
        }
      </style>
    </head>
    <body>
      <h1>RAG Diagnostic</h1>
      
      <div class="card query-form">
        <form method="GET" action="/api/rag-diagnostic">
          <div>
            <label for="query">Test Query:</label>
            <input type="text" id="query" name="query" value="${query}" required />
          </div>
          <div>
            <label for="collection">Collection:</label>
            <input type="text" id="collection" name="collection" value="${collection}" />
          </div>
          <div>
            <label for="filter">Filter (JSON):</label>
            <textarea id="filter" name="filter" rows="2">${filterString}</textarea>
          </div>
          <div>
            <label for="limit">Result Limit:</label>
            <input type="number" id="limit" name="limit" value="${limit}" min="1" max="50" />
          </div>
          <button type="submit">Test Query</button>
        </form>
      </div>
    `;
    
    // Extract significant terms from the query
    const queryTerms = query.toLowerCase()
      .replace(/[^\w\s]/g, '')
      .split(/\s+/)
      .filter(term => term.length > 3 && !['what', 'where', 'when', 'which', 'with', 'that', 'this', 'have', 'from', 'about', 'find'].includes(term));
    
    console.log(`[RAG Diagnostic] Testing query: "${query}"`);
    console.log(`[RAG Diagnostic] Collection: ${collection}, Filter:`, filter);
    
    // Generate embedding for the query
    console.log(`[RAG Diagnostic] Generating embedding...`);
    const startEmbedTime = Date.now();
    const embedding = await generateEmbeddingsWithFallback(query);
    const embedTime = Date.now() - startEmbedTime;
    
    // Measure time for vector search
    const startSearchTime = Date.now();
    
    // Perform the vector search
    const dbCollection = await astraDb.collection(collection);
    
    console.log(`[RAG Diagnostic] Collection ready, executing vector search with includeSimilarity enabled`);
    
    const results = await dbCollection.find(
      filter,
      {
        sort: { $vector: embedding },
        limit: limit,
        includeSimilarity: true  // This is critical for getting similarity scores
      }
    ).toArray();
    
    const searchTime = Date.now() - startSearchTime;
    console.log(`[RAG Diagnostic] Vector search completed in ${searchTime}ms, found ${results.length} documents`);
    
    // Log raw results to inspect similarity values
    console.log(`[RAG Diagnostic] First result sample:`, 
      results.length > 0 ? 
        {
          _id: results[0]._id,
          name: results[0].name || results[0].title,
          _similarity: results[0]._similarity,
          keys: Object.keys(results[0])
        } : 'No results'
    );
    
    // Calculate mean similarity
    const meanSimilarity = results.length > 0 
      ? results.reduce((sum, doc) => {
          // Handle cases where _similarity might be undefined
          const similarity = typeof doc._similarity === 'number' ? doc._similarity : 0;
          return sum + similarity;
        }, 0) / results.length
      : 0;
    
    console.log(`[RAG Diagnostic] Mean similarity: ${meanSimilarity}`);
    
    // Add statistics to HTML
    html += `
      <div class="card">
        <h2>Query Analysis</h2>
    `;
    
    // Check if similarity scores are missing
    const hasMissingSimilarity = results.length > 0 && 
      results.some(doc => typeof doc._similarity !== 'number');
    
    if (hasMissingSimilarity) {
      html += `
        <div class="warning-box">
          <strong>Warning:</strong> Some or all similarity scores are missing from the AstraDB results.
          <p>
            This could be due to:
            <ul>
              <li>The <code>includeSimilarity: true</code> parameter not being properly applied in your vector queries</li>
              <li>A version mismatch in the AstraDB client library</li>
              <li>An issue with how the vector search is configured in AstraDB</li>
            </ul>
            <p>Please check the console logs for more details about the raw document properties.</p>
            <p>Try updating the AstraDB client library to the latest version: <code>npm install @datastax/astra-db-ts@latest</code></p>
          </p>
        </div>
      `;
    }
    
    html += `
        <div class="stats">
          <div class="stat-card">
            <div>Retrieved Documents</div>
            <div class="stat-value">${results.length}</div>
          </div>
          <div class="stat-card">
            <div>Search Time</div>
            <div class="stat-value">${searchTime}ms</div>
          </div>
          <div class="stat-card">
            <div>Embedding Time</div>
            <div class="stat-value">${embedTime}ms</div>
          </div>
          <div class="stat-card">
            <div>Mean Similarity</div>
            <div class="stat-value">${Math.round(meanSimilarity * 100) / 100}${hasMissingSimilarity ? ' (incomplete)' : ''}</div>
          </div>
        </div>
        
        <h3>Query Terms</h3>
        <p>${queryTerms.length > 0 ? queryTerms.map(term => `<span class="terms">${term}</span>`).join(' ') : 'No significant terms extracted'}</p>
      </div>
    `;
    
    // Add document results to HTML
    html += `
      <div class="card">
        <h2>Retrieved Documents</h2>
    `;
    
    if (results.length === 0) {
      html += `<p>No documents found for this query.</p>`;
    } else {
      results.forEach((doc, index) => {
        const name = doc.name || doc.title || doc.campName || "Unknown";
        
        // Better handling of similarity values
        let similarityValue = 'N/A';
        let similarityClass = 'similarity';
        
        if (typeof doc._similarity === 'number') {
          similarityValue = (Math.round(doc._similarity * 100) / 100).toFixed(2);
        } else {
          // If similarity is missing, add a warning class
          similarityClass += ' missing';
        }
        
        const location = doc.location || doc.playa_location || 'Unknown location';
        const description = (doc.description || doc.content || doc.pageContent || '').substring(0, 200) + '...';
        
        // Calculate matched terms
        const content = (doc.description || doc.content || doc.pageContent || '').toLowerCase();
        const docName = (doc.name || doc.title || '').toLowerCase();
        const matchedTerms = queryTerms.filter(term => 
          content.includes(term) || docName.includes(term)
        );
        
        html += `
          <div class="doc-card">
            <h3>${index + 1}. ${name}</h3>
            <div>
              <span class="score ${similarityClass}">Similarity: ${similarityValue}</span>
              <span class="location">${location}</span>
            </div>
            <div class="description">${description}</div>
        `;
        
        if (matchedTerms.length > 0) {
          html += `
            <div style="margin-top: 8px;">
              <strong>Matched Terms:</strong> 
              ${matchedTerms.map(term => `<span class="terms">${term}</span>`).join(' ')}
            </div>
          `;
        }
        
        // Add the raw document keys for debugging
        html += `
          <div style="margin-top: 8px; font-size: 12px; color: #666;">
            <details>
              <summary>Debug Info</summary>
              <div style="margin-top: 5px;">
                <strong>Document keys:</strong> ${Object.keys(doc).join(', ')}
                <br>
                <strong>Has _similarity:</strong> ${doc.hasOwnProperty('_similarity') ? 'Yes' : 'No'}
              </div>
            </details>
          </div>
        `;
        
        html += `</div>`;
      });
    }
    
    html += `
      </div>
    </body>
    </html>
    `;
    
    return new Response(
      html,
      { 
        status: 200,
        headers: {
          'Content-Type': 'text/html',
        }
      }
    );
    
  } catch (error) {
    console.error('RAG diagnostic error:', error);
    
    return new Response(
      `<html><body><h1>Error</h1><p>${error instanceof Error ? error.message : 'Unknown error'}</p></body></html>`,
      { 
        status: 500,
        headers: {
          'Content-Type': 'text/html',
        }
      }
    );
  }
}

// Generate the HTML interface when no query is provided
function generateHtmlInterface() {
  return `
  <!DOCTYPE html>
  <html>
  <head>
    <title>RAG Diagnostic Tool</title>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
      body {
        font-family: system-ui, -apple-system, sans-serif;
        background-color: #111;
        color: #eee;
        line-height: 1.5;
        padding: 20px;
        max-width: 800px;
        margin: 0 auto;
      }
      h1, h2 { color: #fff; }
      .card {
        background-color: #222;
        border-radius: 8px;
        padding: 20px;
        margin-bottom: 20px;
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.2);
      }
      input[type="text"], textarea {
        background-color: #333;
        border: 1px solid #444;
        padding: 8px 12px;
        border-radius: 4px;
        color: #eee;
        width: 100%;
        margin: 4px 0 12px 0;
      }
      button {
        background-color: #3b82f6;
        color: white;
        padding: 8px 16px;
        border: none;
        border-radius: 4px;
        cursor: pointer;
      }
      button:hover {
        background-color: #2563eb;
      }
      .example {
        background-color: #333;
        padding: 8px 12px;
        border-radius: 4px;
        margin-top: 4px;
        font-family: monospace;
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <h1>RAG Diagnostic Tool</h1>
    <p>Test your RAG (Retrieval Augmented Generation) system by entering a query below to see what documents are retrieved.</p>
    
    <div class="card">
      <h2>Test RAG Query</h2>
      <form method="GET" action="/api/rag-diagnostic">
        <div>
          <label for="query">Query:</label>
          <input type="text" id="query" name="query" placeholder="Enter a query to test..." required />
        </div>
        <div>
          <label for="collection">Collection:</label>
          <input type="text" id="collection" name="collection" value="usersandloobricates" />
        </div>
        <div>
          <label for="filter">Filter (JSON):</label>
          <textarea id="filter" name="filter" rows="2">{"dataType":"camp"}</textarea>
        </div>
        <div>
          <label for="limit">Result Limit:</label>
          <input type="number" id="limit" name="limit" value="10" min="1" max="50" />
        </div>
        <button type="submit">Test Query</button>
      </form>
    </div>
    
    <div class="card">
      <h2>Example Queries</h2>
      <p>Click any example to test it:</p>
      
      <div class="example" onclick="testQuery('camps with yoga and meditation')">
        camps with yoga and meditation
      </div>
      
      <div class="example" onclick="testQuery('looking for food camps')">
        looking for food camps
      </div>
      
      <div class="example" onclick="testQuery('places to dance on the playa')">
        places to dance on the playa
      </div>
      
      <div class="example" onclick="testQuery('art installations at burning man')">
        art installations at burning man
      </div>
    </div>
    
    <script>
      function testQuery(query) {
        const form = document.querySelector('form');
        document.getElementById('query').value = query;
        form.submit();
      }
    </script>
  </body>
  </html>
  `;
} 