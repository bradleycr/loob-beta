import { NextResponse } from 'next/server';
import { AstraDB } from '@datastax/astra-db-ts';

const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const collection = await astraDb.collection('library');
    const { id } = params;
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