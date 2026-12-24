import type { Metadata } from 'next';
import AboutTour from '@/components/AboutTour';

export const metadata: Metadata = {
  title: 'About Loob — reducing friction',
  description:
    'Take a visual tour of Loob: meet your companion, open the Loobrary lending library, host an event with Bespoke needs, find your Loobricate, and see how borrowing works.',
};

export default function AboutPage() {
  return <AboutTour />;
}
