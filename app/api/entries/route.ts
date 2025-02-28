import { NextResponse, NextRequest } from 'next/server';
import * as astraDb from '../../../lib/astraDB';

export async function POST(request: Request) {
  try {
    const data = await request.json();
    
    // Validate required fields
    if (!data.title || !data.description || !data.offeringType) {
      return NextResponse.json(
        { error: 'Required fields missing' },
        { status: 400 }
      );
    }
    
    // Get the entries collection
    const entriesCollection = await astraDb.getCollection('entries');
    
    // Create the entry
    const entry = {
      ...data,
      dataType: 'userEntry',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    
    // Insert the entry into the database
    const result = await entriesCollection.insertOne(entry);
    
    return NextResponse.json({
      _id: result.insertedId,
      message: 'Entry created successfully',
      ...entry
    }, { status: 201 });
  } catch (error) {
    console.error('Error creating entry:', error);
    return NextResponse.json(
      { error: 'Failed to create entry', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl?.searchParams;
    
    if (!searchParams) {
      throw new Error('Invalid request URL');
    }
    
    const offeringType = searchParams.get('offeringType');
    const userId = searchParams.get('userId');
    const loobricateId = searchParams.get('loobricateId');
    const tags = searchParams.get('tags');
    const search = searchParams.get('search');
    
    // Build filter object
    const filter: Record<string, any> = {
      dataType: 'userEntry'
    };
    
    if (offeringType) {
      filter.offeringType = offeringType;
    }
    
    if (userId) {
      filter.createdBy = userId;
    }
    
    if (loobricateId) {
      filter.loobricateId = loobricateId;
    }
    
    if (tags) {
      filter.tags = { $in: tags.split(',') };
    }
    
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Get the entries collection
    const entriesCollection = await astraDb.getCollection('entries');
    
    // Find entries matching the filter
    const result = await entriesCollection.find(filter);
    const entries = result.data;
    
    return NextResponse.json(entries);
  } catch (error) {
    console.error('Error fetching entries:', error);
    return NextResponse.json(
      { error: 'Failed to fetch entries' },
      { status: 500 }
    );
  }
} 