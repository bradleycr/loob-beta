import { NextRequest, NextResponse } from 'next/server';
import { get } from '@vercel/blob';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Public media proxy for the project's private Vercel Blob store.
// Only generated/uploaded Loob image paths can be read through this route.
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await params;
    const pathname = segments
      .map((s) => decodeURIComponent(s))
      .filter((s) => s && s !== '.' && s !== '..')
      .join('/');
    if (!pathname.startsWith('loob-images/')) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
    if (!token) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const result = await get(pathname, { access: 'private', token });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    // Buffer the object before returning it. Returning the Blob SDK stream
    // directly produced an empty 200 on Vercel; images are capped at 5MB.
    const body = new Uint8Array(await new Response(result.stream).arrayBuffer());
    if (body.byteLength === 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const headers = new Headers();
    headers.set('Content-Type', result.blob.contentType || 'application/octet-stream');
    headers.set('Content-Length', String(body.byteLength));
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    return new NextResponse(body, { status: 200, headers });
  } catch (error) {
    console.error('Blob image proxy error:', error);
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}
