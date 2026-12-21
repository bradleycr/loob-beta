import type { Metadata } from 'next';
import UnlockAdmin from '@/components/UnlockAdmin';

export const metadata: Metadata = {
  title: 'Unlock tags — Loob',
  description: 'Mint, print and revoke Loob unlock tags for companions and loobricates.',
};

export default function UnlocksPage() {
  return <UnlockAdmin />;
}
