'use client';

import React, { Suspense } from 'react';
import { OmiBrowserLink } from '../../components/OmiBrowserLink';
import { use } from 'react';

// Loading fallback component
const Loading = () => (
  <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-900 to-black">
    <div className="text-white text-lg">Loading...</div>
  </div>
);

export default function OmiBrowserLinkPage({ searchParams }: { searchParams: { uid?: string } }) {
  return (
    <Suspense fallback={<Loading />}>
      <OmiBrowserLink />
    </Suspense>
  );
} 