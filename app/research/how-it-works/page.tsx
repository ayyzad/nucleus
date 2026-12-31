import type { Metadata } from 'next';
import { Guide } from '@/components/explore/Guide';
import { open, type Lists } from '@/lib/explore/page';

export const metadata: Metadata = { title: 'How This All Works' };
export default async function HowItWorks({ searchParams }: Lists) { return <Guide s={(await open('/how-it-works', searchParams)).s} />; }
