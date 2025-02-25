import { NextRequest, NextResponse } from 'next/server';
import { AstraDB } from "@datastax/astra-db-ts";

// Initialize AstraDB
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

export async function GET() {
  try {
    const collection = await astraDb.collection('usersandloobricates');
    
    // Fetch all documents that are loobricates
    const loobricates = await collection.find({
      dataType: 'loobricate'
    }).toArray();

    // Transform the data for the response
    const transformedLoobricates = loobricates.map(l => ({
      id: l._id,
      name: l.name || 'Unnamed Loobricate',
      description: l.description || '',
      address: l.addressLine1 ? `${l.addressLine1}, ${l.city || 'Berlin'}` : '',
      adminUsername: l.adminUsername || '',
      tags: l.tags || [],
      type: l.type || 'community',
      members: l.members || [],
      admins: l.admins || [],
      email: l.email,
      location: l.location,
      dataType: 'loobricate',
      profilePhoto: l.profilePhoto,
      profilePhotoPath: l.profilePhotoPath,
      coverPhoto: l.coverPhoto,
      coverPhotoPath: l.coverPhotoPath,
      isLoobricate: true
    }));
    
    return NextResponse.json(transformedLoobricates);
  } catch (error) {
    console.error('Error fetching loobricates:', error);
    return NextResponse.json(
      { error: 'Failed to fetch loobricates' }, 
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // Validate required fields
    if (!body.name || !body.description) {
      return NextResponse.json(
        { error: 'Name and description are required' },
        { status: 400 }
      );
    }

    // Ensure isLoobricate is always true
    const loobricateData = {
      ...body,
      dataType: 'loobricate',
      isLoobricate: true,
      createdAt: new Date().toISOString()
    };

    const collection = await astraDb.collection('usersandloobricates');
    const result = await collection.insertOne(loobricateData);
    
    return NextResponse.json({
      ...loobricateData,
      _id: result.insertedId
    });
  } catch (error) {
    console.error('Error creating loobricate:', error);
    return NextResponse.json(
      { error: 'Failed to create loobricate' },
      { status: 500 }
    );
  }
} 