"use client";

import { ReactNode } from 'react';

type AuthWrapperProps = {
  children: ReactNode;
};

/**
 * Simplified AuthWrapper component
 * Now just passes through the children since authentication
 * is handled in the ClientLayout component
 */
export const AuthWrapper = ({ children }: AuthWrapperProps) => {
  return <>{children}</>;
}; 