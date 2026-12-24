import { NextResponse } from 'next/server';
import { astraDb } from '@/lib/astradb';
import { authenticateMemoryRequest, canAccessMemoryUser } from '@/lib/memoryAuth';

export async function GET(request: Request) {
  const auth = await authenticateMemoryRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId')?.trim() || auth.actorId || '';

  if (!userId) {
    return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
  }
  if (!canAccessMemoryUser(auth, userId)) {
    return NextResponse.json({ error: 'You can only read your own memories' }, { status: 403 });
  }

  try {
    const collection = await astraDb.collection('messages');

    // Get today's date at midnight UTC
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    // Query for dumps from today for this user
    const dumps = await collection.find({
      userId: userId,
      type: 'daily_dump',
      createdAt: { $gte: today.toISOString() }
    }).toArray();

    return NextResponse.json({
      hasDumped: dumps.length > 0
    });
  } catch (error) {
    console.error('Error checking daily dump status:', error);
    return NextResponse.json(
      { error: 'Failed to check daily dump status' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await authenticateMemoryRequest(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { userId: requestedUserId, content } = await request.json().catch(() => ({}));
    const userId = typeof requestedUserId === 'string' ? requestedUserId.trim() : (auth.actorId || '');

    if (!userId || !content) {
      return NextResponse.json(
        { error: 'User ID and content are required' },
        { status: 400 }
      );
    }
    if (!canAccessMemoryUser(auth, userId)) {
      return NextResponse.json({ error: 'You can only write your own memories' }, { status: 403 });
    }

    const collection = await astraDb.collection('messages');

    // Create new daily dump
    await collection.insertOne({
      userId,
      type: 'daily_dump',
      content,
      createdAt: new Date().toISOString()
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error creating daily dump:', error);
    return NextResponse.json(
      { error: 'Failed to create daily dump' },
      { status: 500 }
    );
  }
} 