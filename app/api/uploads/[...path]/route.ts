import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';

const UPLOAD_ROOT = path.join(process.cwd(), 'data', 'uploads');

const TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};

export async function GET(_request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const { path: segments } = await params;
    const safe = segments.filter((s) => /^[a-zA-Z0-9_.-]+$/.test(s) && !s.startsWith('.'));
    if (safe.length === 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const filePath = path.join(UPLOAD_ROOT, ...safe);
    if (!filePath.startsWith(UPLOAD_ROOT)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const data = await readFile(filePath);
    const ext = (safe[safe.length - 1].split('.').pop() || '').toLowerCase();
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}
