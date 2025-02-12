import { NextResponse } from 'next/server';
import { astraDb, validateConnection } from '@/lib/astraDB';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Log environment variables (sanitized)
    const config = {
      hasToken: !!process.env.ASTRA_DB_APPLICATION_TOKEN,
      hasEndpoint: !!process.env.ASTRA_DB_ENDPOINT,
      hasNamespace: !!process.env.ASTRA_DB_NAMESPACE,
      endpoint: process.env.ASTRA_DB_ENDPOINT,
      namespace: process.env.ASTRA_DB_NAMESPACE,
      tokenPrefix: process.env.ASTRA_DB_APPLICATION_TOKEN?.substring(0, 8)
    };
    
    console.log('AstraDB Config:', config);

    // First validate the connection
    const isConnected = await validateConnection();
    if (!isConnected) {
      throw new Error('Failed to validate AstraDB connection');
    }

    // Test database operations
    try {
      // Test collection access
      const collection = await astraDb.collection('usersandloobricates');
      
      // Test query execution
      const testQuery = await collection.find({}, { limit: 1 }).toArray();
      
      // Test collection creation
      const testCollection = 'test_collection';
      await astraDb.createCollection(testCollection, {
        vector: {
          dimension: 1536,
          metric: 'cosine'
        }
      });

      return NextResponse.json({
        status: 'success',
        message: 'AstraDB connection and operations successful',
        config,
        hasResults: testQuery.length > 0,
        collections: {
          usersandloobricates: true,
          test_collection: true
        }
      });

    } catch (dbError) {
      console.error('Database operation error:', dbError);
      return NextResponse.json({
        status: 'error',
        message: 'Database operations failed',
        error: dbError instanceof Error ? dbError.message : 'Unknown database error',
        config,
        stack: dbError instanceof Error ? dbError.stack : undefined
      }, { status: 500 });
    }

  } catch (error) {
    console.error('AstraDB Test Error:', error);
    return NextResponse.json({
      status: 'error',
      message: error instanceof Error ? error.message : 'Unknown error',
      error: error instanceof Error ? {
        name: error.name,
        message: error.message,
        stack: error.stack
      } : error,
      config: {
        hasToken: !!process.env.ASTRA_DB_APPLICATION_TOKEN,
        hasEndpoint: !!process.env.ASTRA_DB_ENDPOINT,
        hasNamespace: !!process.env.ASTRA_DB_NAMESPACE
      }
    }, { status: 500 });
  }
} 