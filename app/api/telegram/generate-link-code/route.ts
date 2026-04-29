import { NextResponse } from 'next/server';
import { getCollection } from '../../../../lib/astradb';
import { nanoid } from 'nanoid';

export async function POST(req: Request) {
  try {
    const { userId } = await req.json();

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    // Generate a unique 6-character code
    const code = nanoid(6).toUpperCase();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now

    // Store the code in the database
    const collection = await getCollection('telegramLinkCodes');
    await collection.insertOne({
      code,
      userId,
      expiresAt,
      used: false,
      createdAt: new Date()
    });

    return NextResponse.json({
      code,
      expiresAt
    });
  } catch (error) {
    console.error('Error generating link code:', error);
    return NextResponse.json(
      { error: 'Failed to generate link code' },
      { status: 500 }
    );
  }
} 