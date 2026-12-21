import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

// Local-disk image storage used in place of the retired Supabase project.
// Files live under data/uploads/<bucket>/<path>/<file> and are served by
// app/api/uploads/[...path]/route.ts.
const UPLOAD_ROOT = path.join(process.cwd(), 'data', 'uploads');
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function safeSegment(value: string, fallback: string) {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  return cleaned || fallback;
}

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const file = form.get('file');
    const userId = String(form.get('userId') || '');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }
    if (!userId || userId.startsWith('anon-')) {
      return NextResponse.json({ error: 'Please sign in to upload images.' }, { status: 401 });
    }
    if (!ALLOWED.includes(file.type)) {
      return NextResponse.json({ error: 'Unsupported file type. Use JPEG, PNG, WebP or GIF.' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'File size exceeds the 5MB limit.' }, { status: 400 });
    }

    const bucket = safeSegment(String(form.get('bucket') || 'entry-photos'), 'entry-photos');
    const sub = safeSegment(String(form.get('path') || 'misc'), 'misc');
    const dir = path.join(UPLOAD_ROOT, bucket, sub);
    await mkdir(dir, { recursive: true });

    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
    const fileName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const bytes = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(dir, fileName), bytes);

    const rel = `${bucket}/${sub}/${fileName}`;
    return NextResponse.json({ url: `/api/uploads/${rel}`, path: rel }, { status: 201 });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ error: 'Failed to upload image' }, { status: 500 });
  }
}
