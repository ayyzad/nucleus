import type { Metadata } from 'next';
import { Home } from '@/components/explore/Home';
import { open, type Lists } from '@/lib/explore/page';

export const metadata: Metadata = { title: 'All research' };
export default async function Overview({ searchParams }: Lists) { return <Home s={(await open('', searchParams)).s} />; }
