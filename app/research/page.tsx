import type { Metadata } from 'next';
import { foundIn } from '@/components/explore/Articles';
import { Home } from '@/components/explore/Home';
import { open, type Lists } from '@/lib/explore/page';
import { SITE } from '@/lib/site';

export const metadata: Metadata = { title: { absolute: SITE } };
export default async function Overview({ searchParams }: Lists) { const { s } = await open('', searchParams), found = s.view === 'map' ? undefined : await foundIn(s); return <Home s={s} found={found} />; }
