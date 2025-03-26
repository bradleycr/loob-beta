"use client";

import { ReactNode } from 'react';
import { ProtectedRoute } from '../../components/ProtectedRoute';

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute type="user" allowAnonymous={false}>
      <div className="profile-layout">
        {/* Profile header, navigation, etc. could go here */}
        <main>{children}</main>
      </div>
    </ProtectedRoute>
  );
} 