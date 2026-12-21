import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Tells the client whether chat is pinned to one model by this deployment.
 * Mirrors USE_CLUSTER_LLM in app/api/chat/route.ts: when a cluster base URL
 * and key are configured, every chat request goes to LOOB_CHAT_MODEL and the
 * model picker cannot change anything.
 */
export async function GET() {
  const baseUrl = process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL;
  const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
  const pinned = Boolean(baseUrl && apiKey);
  const model = pinned ? (process.env.LOOB_CHAT_MODEL || 'deepseek-v4_1-flash') : null;
  return NextResponse.json({ pinned, model });
}
