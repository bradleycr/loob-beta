import { NextRequest, NextResponse } from 'next/server';
import { routeLoobrary } from '@/lib/loobrary/http';
import { runWithBlobGraph } from '@/lib/loobrary/blob-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-loobrary-key, x-loob-admin-key',
};

async function handler(
  req: NextRequest,
  ctx: { params: Promise<{ path?: string[] }> }
): Promise<NextResponse> {
  const { path } = await ctx.params;
  const method = req.method.toUpperCase();

  let body: any = undefined;
  if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
    const text = await req.text();
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        return NextResponse.json(
          { error: 'Invalid JSON body', code: 'invalid_json' },
          { status: 400, headers: CORS_HEADERS }
        );
      }
    }
  }

  const headers: Record<string, string | undefined> = {};
  req.headers.forEach((v, k) => {
    headers[k.toLowerCase()] = v;
  });

  const result = await runWithBlobGraph(() =>
    routeLoobrary({
      method,
      segments: path || [],
      query: req.nextUrl.searchParams,
      body,
      headers,
    })
  );

  return NextResponse.json(result.body, {
    status: result.status,
    headers: CORS_HEADERS,
  });
}

export const GET = handler;
export const POST = handler;
export const PATCH = handler;

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
