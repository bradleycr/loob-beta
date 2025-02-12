import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  const formData = await request.formData();
  const label = formData.get('label');
  const frames = formData.getAll('frames');

  // Implement your actual saving logic here
  console.log('Received capture data:', {
    label,
    frameCount: frames.length
  });

  return NextResponse.json({ success: true });
} 