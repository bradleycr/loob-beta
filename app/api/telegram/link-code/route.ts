import { NextResponse } from 'next/server';
import { getSessionCookie } from '@/lib/auth';
import { getCollection } from '@/lib/astradb';
import { consumeTelegramLinkCode, createTelegramLinkCode } from '@/lib/telegramLink';

/**
 * Issue a Telegram link code for the signed-in account.
 *
 * The signed-in session decides whose code this is; the body `userId` is only
 * honoured in non-production (tests / local tooling) where there is no cookie.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));

    let session: Awaited<ReturnType<typeof getSessionCookie>> = null;
    try {
      session = await getSessionCookie();
    } catch {
      session = null; // outside a request scope (tests)
    }

    let userId: string | undefined =
      session && !session.isAnonymous && session.userId ? String(session.userId) : undefined;

    if (!userId) {
      if (process.env.NODE_ENV === 'production') {
        return NextResponse.json(
          { success: false, message: 'Sign in to link Telegram' },
          { status: 401 }
        );
      }
      userId = body?.userId ? String(body.userId) : undefined;
    }

    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'User ID is required' },
        { status: 400 }
      );
    }

    // Verify the user exists before issuing a code.
    const usersCollection = await getCollection('usersandloobricates');
    const user = await usersCollection.findOne({ _id: userId });
    if (!user) {
      return NextResponse.json(
        { success: false, message: 'User not found' },
        { status: 404 }
      );
    }

    const { code, expiresAt } = await createTelegramLinkCode(userId);

    return NextResponse.json({
      success: true,
      code,
      expiresAt: expiresAt.toISOString(),
      userId,
    });
  } catch (error) {
    console.error('Error generating Telegram link code:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * Verify a code from the web side (used by tests and manual diagnostics).
 * The bot redeems codes through `consumeTelegramLinkCode` directly.
 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const code = url.searchParams.get('code');

    if (!code) {
      return NextResponse.json(
        { success: false, message: 'Code is required' },
        { status: 400 }
      );
    }

    const result = await consumeTelegramLinkCode(code);

    if (result.status === 'invalid') {
      return NextResponse.json(
        { success: false, message: 'Invalid or expired code' },
        { status: 404 }
      );
    }
    if (result.status === 'expired') {
      return NextResponse.json(
        { success: false, message: 'Code has expired' },
        { status: 410 }
      );
    }

    return NextResponse.json({
      success: true,
      userId: result.userId,
      message: 'Telegram account successfully linked',
    });
  } catch (error) {
    console.error('Error verifying Telegram link code:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
