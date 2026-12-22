import { NextResponse } from 'next/server';

/**
 * Password reset is retired. Passwordless accounts sign in with an email link
 * from POST /api/auth/magic-link, which does not need a reset step.
 */
export async function POST() {
  return NextResponse.json(
    {
      error: 'Password reset is no longer used. Request a sign-in link instead.',
      code: 'magic_link_only',
    },
    { status: 410 }
  );
}
