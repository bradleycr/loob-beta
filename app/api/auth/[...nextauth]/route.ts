// Important: import polyfill first to ensure globals are available
import '../../../../lib/polyfill';

// Conditionally handle browser APIs
if (typeof window === 'undefined' && !global.self) {
  // Ensure self is defined for server-side execution
  (global as any).self = global;
}

// Simple export for NextAuth that avoids build-time issues
import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { getCollection } from '../../../../lib/astraDB';

// Auth options definition
export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error('Please enter an email and password');
        }

        try {
          const users = await getCollection('users');
          const user = await users.findOne({ email: credentials.email });

          if (!user) {
            throw new Error('No user found with this email');
          }

          if (user.password !== credentials.password) {
            throw new Error('Invalid password');
          }

          return {
            id: user.id,
            email: user.email,
            name: user.name,
          };
        } catch (error) {
          console.error('Auth error:', error);
          throw new Error('Authentication failed');
        }
      }
    })
  ],
  session: {
    strategy: 'jwt',
  },
  pages: {
    signIn: '/login',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },
};

// Use dynamic import to avoid issues during build time
async function getNextAuth() {
  try {
    // Dynamically import NextAuth only when needed (runtime)
    const { default: NextAuth } = await import('next-auth');
    return NextAuth(authOptions);
  } catch (error) {
    console.error("NextAuth initialization error:", error);
    return {
      GET: () => new Response("NextAuth initialization failed", { status: 500 }),
      POST: () => new Response("NextAuth initialization failed", { status: 500 })
    };
  }
}

// Export handler functions that will be resolved at runtime, not build time
export async function GET(req: Request) {
  const handler = await getNextAuth();
  return handler.GET(req);
}

export async function POST(req: Request) {
  const handler = await getNextAuth();
  return handler.POST(req);
} 