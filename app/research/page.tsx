import type { Metadata } from 'next';
import { Home } from '@/components/explore/Home';
import { open, type Lists } from '@/lib/explore/page';
import { SITE } from '@/lib/site';

export const metadata: Metadata = { title: { absolute: SITE } };
export default async function Overview({ searchParams }: Lists) { return <Home s={(await open('', searchParams)).s} />; }
