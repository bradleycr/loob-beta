import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const uid = searchParams.get('uid');

  // If we have a UID, we'll handle it in the page component
  return NextResponse.next();
} 