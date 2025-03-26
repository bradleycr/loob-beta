"use client";

import { ReactNode } from 'react';
import { ProtectedRoute } from '../../components/ProtectedRoute';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute type="admin" redirectTo="/admin/login">
      <div className="admin-layout">
        {/* Admin header, sidebar, etc. could go here */}
        <main>{children}</main>
      </div>
    </ProtectedRoute>
  );
} 