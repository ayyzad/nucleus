import type { Metadata } from 'next';
import { EventsView } from '@/components/EventsView';
import { fmtDate } from '@/lib/format';
import { load, type PageProps } from '@/lib/page';
import { Head } from '@/components/layout';

export const metadata: Metadata = { title: 'Events' };
export default async function Events({ params }: PageProps) {
  const { m } = await load(params);
  const now = Number(m.asOf.slice(0, 4));
  return (
    <div className="page">
      <Head title="Events">What is due and what has happened, measured from {fmtDate(m.asOf)}. Dates carry the precision the source gave, so “2027” means some time that year.</Head>
      <EventsView rows={m.events} years={[now - 2, now + 4]} />
    </div>
  );
}
