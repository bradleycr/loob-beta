/**
 * NextAuth Route Configuration
 * 
 * This file is a placeholder for the NextAuth route handler.
 * The actual implementation is provided at runtime via dynamic import
 * to avoid issues during static build of Next.js.
 */

// Simplified handler to return a message during build
export function GET() {
  return new Response('NextAuth API - Authentication Endpoint');
}

export function POST() {
  return new Response('NextAuth API - Authentication Endpoint');
}

// The real implementation will be loaded at runtime
// See app/providers/AuthProvider.tsx for the client-side implementation 