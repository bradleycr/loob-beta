import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db/index';
import {
  createMemoryToken,
  getSessionUserIdFromRequest,
} from '@/lib/memoryAuth';

const MAX_TOKENS_PER_USER = 10;

async function signedInUser(request: Request): Promise<string | null> {
  const userId = getSessionUserIdFromRequest(request);
  if (!userId) return null;
  try {
    const users = await getDb().collection('usersandloobricates');
    const account = await users.findOne({ _id: userId, dataType: 'userAccount' });
    return account ? userId : null;
  } catch (error) {
    console.error('Memory token session lookup failed:', error);
    return null;
  }
}

/** List active external-agent tokens (never returns the token itself). */
export async function GET(request: NextRequest) {
  const userId = await signedInUser(request);
  if (!userId) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  try {
    const users = await getDb().collection('usersandloobricates');
    const docs: any[] = (await users
      .find({ dataType: 'memoryToken', userId }, { limit: 50 })
      .toArray()) || [];
    const tokens = docs
      .map((doc) => ({
        id: String(doc._id || ''),
        label: String(doc.label || 'External agent'),
        prefix: String(doc.prefix || ''),
        createdAt: doc.createdAt || null,
      }))
      .filter((token) => token.id)
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
    return NextResponse.json({ tokens });
  } catch (error) {
    console.error('List memory tokens error:', error);
    return NextResponse.json({ error: 'Failed to load memory tokens' }, { status: 500 });
  }
}

/** Mint a new token. The raw token is returned once and only its hash is stored. */
export async function POST(request: NextRequest) {
  const userId = await signedInUser(request);
  if (!userId) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const label = String(body?.label || 'External agent').trim().slice(0, 60) || 'External agent';

    const users = await getDb().collection('usersandloobricates');
    const existing: any[] = (await users
      .find({ dataType: 'memoryToken', userId }, { limit: MAX_TOKENS_PER_USER + 1 })
      .toArray()) || [];
    if (existing.length >= MAX_TOKENS_PER_USER) {
      return NextResponse.json(
        { error: `You can have at most ${MAX_TOKENS_PER_USER} memory tokens. Revoke one first.` },
        { status: 400 }
      );
    }

    const { token, prefix, hash } = createMemoryToken();
    const id = `mtok_${crypto.randomBytes(8).toString('hex')}`;
    const createdAt = new Date().toISOString();
    await users.insertOne({
      _id: id,
      dataType: 'memoryToken',
      userId,
      label,
      prefix,
      hash,
      createdAt,
    });

    return NextResponse.json(
      { token, tokenInfo: { id, label, prefix, createdAt } },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create memory token error:', error);
    return NextResponse.json({ error: 'Failed to create memory token' }, { status: 500 });
  }
}

/** Revoke a token by id. */
export async function DELETE(request: NextRequest) {
  const userId = await signedInUser(request);
  if (!userId) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Missing required query parameter: id' }, { status: 400 });
  }

  try {
    const users = await getDb().collection('usersandloobricates');
    const result = await users.deleteOne({ _id: id, dataType: 'memoryToken', userId });
    if (!result?.deletedCount) {
      return NextResponse.json({ error: 'Memory token not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Revoke memory token error:', error);
    return NextResponse.json({ error: 'Failed to revoke memory token' }, { status: 500 });
  }
}
