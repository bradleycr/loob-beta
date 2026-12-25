// GET / POST / DELETE /api/chat/history
//
// Server-side chat threads for the signed-in account. The account id always
// comes from the verified session cookie; a `userId` in the body or query is
// ignored, so one account can never read or write another account's thread.
// Guests get `{ signedIn: false, messages: [] }` and keep their thread in the
// browser instead.

import { NextRequest, NextResponse } from 'next/server';
import { getSessionCookie, type UserSession } from '@/lib/auth';
import { getCompanionById } from '@/lib/companions';
import {
  appendChatThreadMessages,
  clearChatThread,
  loadChatThread,
} from '@/lib/chatThreads';

export const dynamic = 'force-dynamic';

function ownerOf(session: UserSession | null): string | null {
  if (!session || session.isAnonymous) return null;
  return session.userId || null;
}

function companionIdFrom(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  if (!id) return null;
  const companion = getCompanionById(id);
  if (!companion || companion.isBaseCompanion) return null;
  return companion.id;
}

export async function GET(request: NextRequest) {
  const session = await getSessionCookie();
  const userId = ownerOf(session);
  const companionId = companionIdFrom(request.nextUrl.searchParams.get('companion'));
  if (!companionId) {
    return NextResponse.json({ error: 'Unknown companion.' }, { status: 400 });
  }
  if (!userId) {
    return NextResponse.json({ signedIn: false, messages: [] });
  }
  try {
    const messages = await loadChatThread(userId, companionId);
    return NextResponse.json({ signedIn: true, messages });
  } catch (error) {
    console.error('[chat-history] load failed', error);
    return NextResponse.json({ signedIn: true, messages: [], error: 'Could not load chat history.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getSessionCookie();
  const userId = ownerOf(session);
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to save your chat history.' }, { status: 401 });
  }
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const companionId = companionIdFrom(body?.companion);
  if (!companionId) {
    return NextResponse.json({ error: 'Unknown companion.' }, { status: 400 });
  }
  const incoming = Array.isArray(body?.messages) ? body.messages : [];
  try {
    const messages = await appendChatThreadMessages(userId, companionId, incoming);
    return NextResponse.json({ signedIn: true, messages });
  } catch (error) {
    console.error('[chat-history] save failed', error);
    return NextResponse.json({ error: 'Could not save chat history.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getSessionCookie();
  const userId = ownerOf(session);
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to manage your chat history.' }, { status: 401 });
  }
  const companionId = companionIdFrom(request.nextUrl.searchParams.get('companion'));
  if (!companionId) {
    return NextResponse.json({ error: 'Unknown companion.' }, { status: 400 });
  }
  try {
    await clearChatThread(userId, companionId);
    return NextResponse.json({ signedIn: true, messages: [] });
  } catch (error) {
    console.error('[chat-history] clear failed', error);
    return NextResponse.json({ error: 'Could not clear chat history.' }, { status: 500 });
  }
}
