import type { Metadata } from 'next';
import UnlockLanding from '@/components/UnlockLanding';

export const metadata: Metadata = {
  title: 'Loob unlock',
  description: 'Redeem a Loob unlock tag to add a companion or join a loobricate.',
};

export default function UnlockPage({ params }: { params: { code: string } }) {
  return <UnlockLanding code={decodeURIComponent(params.code)} />;
}
