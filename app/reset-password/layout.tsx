"use client";

import React from 'react';

export default function ResetPasswordLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="reset-password-layout w-full h-full">
      {children}
    </div>
  );
} 