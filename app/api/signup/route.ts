import { NextResponse } from 'next/server';

/**
 * Password sign-up is retired. Loob accounts are created by opening the email
 * sign-in link requested through POST /api/auth/magic-link.
 */
export async function POST() {
  return NextResponse.json(
    {
      error: 'Loob accounts use email sign-in links. Request one with POST /api/auth/magic-link.',
      code: 'magic_link_only',
    },
    { status: 410 }
  );
}
