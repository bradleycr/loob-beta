// Important: import polyfill first to ensure globals are available
import '../../../../lib/polyfill';

// Conditionally handle browser APIs
if (typeof window === 'undefined' && !global.self) {
  // Ensure self is defined for server-side execution
  (global as any).self = global;
}

import NextAuth from 'next-auth';
import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { getCollection } from '../../../../lib/astraDB';

// Create options with safer server-side execution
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

          // In a real application, you would verify the password hash here
          // For now, we'll just check if the password matches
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

// Try/catch to ensure this doesn't fail during build
let handler: any;
try {
  handler = NextAuth(authOptions);
} catch (error) {
  console.error("NextAuth initialization error:", error);
  // Provide a fallback handler that returns an error
  handler = {
    GET: () => new Response("NextAuth initialization failed", { status: 500 }),
    POST: () => new Response("NextAuth initialization failed", { status: 500 })
  };
}

export { handler as GET, handler as POST }; 