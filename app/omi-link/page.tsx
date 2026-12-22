'use client';

import { OmiBrowserLink } from '@/components/OmiBrowserLink';
import { FEATURES } from '@/lib/featureFlags';
import { notFound } from 'next/navigation';

export default function OmiLinkPage() {
  if (!FEATURES.omiIntegration) notFound();
  return <OmiBrowserLink />;
} 