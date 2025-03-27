'use client';

import { OmiBrowserLink } from '@/components/OmiBrowserLink';
import { Suspense } from 'react';

export default function OmiBrowserLinkPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <OmiBrowserLink />
    </Suspense>
  );
} 