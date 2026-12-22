import { NextRequest, NextResponse } from 'next/server';
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  storeImage,
} from '../../../lib/imageStorage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Unsupported file type. Use JPEG, PNG, WebP or GIF.' },
        { status: 400 }
      );
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'File size exceeds the 5MB limit.' }, { status: 400 });
    }

    const bucket = String(form.get('bucket') || 'entry-photos').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'entry-photos';
    const sub = String(form.get('path') || 'misc').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'misc';
    const bytes = Buffer.from(await file.arrayBuffer());

    const stored = await storeImage({
      bytes,
      contentType: file.type,
      filename: file.name,
      prefix: `${bucket}/${sub}`,
      allowSvg: false,
    });

    return NextResponse.json(
      {
        url: stored.url,
        path: stored.path,
        cid: stored.cid,
        provider: stored.provider,
        contentType: stored.contentType,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Upload error:', error);
    const message = error instanceof Error ? error.message : 'Failed to upload image';
    const status = /size|Unsupported|empty/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message || 'Failed to upload image' }, { status });
  }
}
