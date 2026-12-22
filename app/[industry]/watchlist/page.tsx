import type { Metadata } from 'next';
import { Head } from '@/components/blocks';
import { WatchView } from '@/components/WatchView';
import { load, type PageProps } from '@/lib/page';
import { entityRow } from '@/lib/rows';

export const metadata: Metadata = { title: 'Watchlist' };
export default async function Watchlist({ params }: PageProps) {
  const { m } = await load(params);
  return <div className="page"><Head title="Watchlist">Your starred names and notes. They are saved in this browser only, so they do not follow you to another device.</Head><WatchView rows={m.E.map(e => entityRow(m, e))} events={m.upcoming} /></div>;
}
