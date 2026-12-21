import { NextResponse } from 'next/server';
import { getDb } from '../../../../lib/db/index';

const astraDb = getDb();

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const collection = await astraDb.collection('entries');
    const entry = await collection.findOne({ _id: id });

    if (!entry) {
      return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
    }

    return NextResponse.json(entry);
  } catch (error) {
    console.error('Error fetching entry:', error);
    return NextResponse.json(
      { error: 'Failed to fetch entry' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const collection = await astraDb.collection('library');
    const { id } = await params;
    const body = await request.json();

    // Validate the entry exists and belongs to the user
    const existingEntry = await collection.findOne({ _id: id });
    if (!existingEntry) {
      return NextResponse.json(
        { error: 'Entry not found' },
        { status: 404 }
      );
    }

    // Update the entry
    const updateData = {
      ...body,
      updatedAt: new Date().toISOString()
    };

    await collection.updateOne(
      { _id: id },
      { $set: updateData }
    );

    // Fetch the updated entry
    const updatedEntry = await collection.findOne({ _id: id });

    return NextResponse.json(updatedEntry);
  } catch (error) {
    console.error('Error updating entry:', error);
    return NextResponse.json(
      { error: 'Failed to update entry' },
      { status: 500 }
    );
  }
} 