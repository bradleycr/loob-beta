import type { Metadata } from 'next';
import UnlockLanding from '@/components/UnlockLanding';

export const metadata: Metadata = {
  title: 'Loob unlock',
  description: 'Redeem a Loob unlock tag to add a companion or join a loobricate.',
};

export default async function UnlockPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <UnlockLanding code={decodeURIComponent(code)} />;
}
