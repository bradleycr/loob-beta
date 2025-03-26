# Authentication in Loob

This document outlines the authentication approach used in the Loob application.

## Overview

Loob uses a hybrid client-side and server-side authentication system:

1. **Client-side authentication** for regular users through the `useAuth` hook
2. **Server-side verification** for admin routes through API routes

This approach replaces the middleware-based authentication with a more explicit and maintainable solution.

## Components and Tools

### Client-Side Authentication

- **useAuth Hook** (`hooks/useAuth.ts`) - Main hook for authentication operations:
  - Login/logout
  - User state management
  - Companion selection
  - Session management

- **ProtectedRoute Component** (`components/ProtectedRoute.tsx`) - Wraps protected content:
  - Supports both user and admin routes
  - Configurable to allow/disallow anonymous users
  - Shows SplashScreen for authentication when needed

### Server-Side Authentication

- **Authentication Utils** (`utils/auth.ts`) - Server-side helpers:
  - Check admin authentication status
  - Protect API routes
  - Validate reset tokens

- **Admin Check API** (`app/api/admin/check-auth/route.ts`) - Endpoint to verify admin authentication

## Authentication Flow

### Regular User Flow

1. User arrives at the application
2. If authentication required, SplashScreen is displayed
3. User logs in or signs up
4. Authentication state is stored in localStorage and context
5. Protected routes check authentication state via the ProtectedRoute component

### Admin User Flow

1. Admin navigates to admin pages
2. ProtectedRoute component checks authentication via API call
3. If not authenticated, redirects to login page
4. If authenticated, displays admin content

## Implementation Example

### Protecting User Routes

```tsx
// In page layouts or components
import { ProtectedRoute } from '../components/ProtectedRoute';

export default function ProfilePage() {
  return (
    <ProtectedRoute type="user">
      <div>Protected user content</div>
    </ProtectedRoute>
  );
}
```

### Protecting Admin Routes

```tsx
// In admin layouts or components
import { ProtectedRoute } from '../components/ProtectedRoute';

export default function AdminLayout({ children }) {
  return (
    <ProtectedRoute type="admin" redirectTo="/admin/login">
      <div className="admin-layout">{children}</div>
    </ProtectedRoute>
  );
}
```

### Using the Auth Hook Directly

```tsx
import { useAuth } from '../hooks/useAuth';

export default function LoginButton() {
  const { login, isLoading, error } = useAuth();
  
  const handleLogin = async () => {
    const result = await login(username, password);
    if (result.success) {
      // Handle success
    }
  };
  
  return <button onClick={handleLogin}>Log In</button>;
}
```

## Protected API Routes

For API routes that need authentication:

```ts
// In API route handlers
import { requireAdminAuth } from '../../../utils/auth';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  // Check admin authentication
  const authError = requireAdminAuth(req);
  if (authError) return authError;
  
  // Continue with protected API logic
  return NextResponse.json({ data: 'protected data' });
}
``` 