import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb } from '../../../../lib/db/index';

const astraDb = getDb();

export async function GET() {
  return NextResponse.json({ ok: true });
}

/**
 * Admin login for a community/venue ("loobricate").
 * Used by LoobricateProfile's Admin Login modal: POST { username, password }.
 * Returns the sanitized loobricate document (no adminPassword).
 */
export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json();

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Username and password are required' },
        { status: 400 }
      );
    }

    const collection = await astraDb.collection('usersandloobricates');
    const docs = await collection.find({ dataType: 'loobricate' }).toArray();
    const wanted = String(username).trim().toLowerCase();
    const loobricate = docs.find(
      (doc: any) =>
        typeof doc.adminUsername === 'string' &&
        doc.adminUsername.trim().toLowerCase() === wanted
    );

    if (!loobricate) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    if (!loobricate.adminPassword) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const isValidPassword = await bcrypt.compare(password, loobricate.adminPassword);
    if (!isValidPassword) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const { adminPassword: _adminPassword, ...sanitized } = loobricate;
    return NextResponse.json(
      { ...sanitized, id: sanitized.id || sanitized._id },
      { status: 200 }
    );
  } catch (error) {
    console.error('Loobricate auth error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
