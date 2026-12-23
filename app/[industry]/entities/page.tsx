import type { Metadata } from 'next';
import { EntityTable } from '@/components/tables';
import { load, type PageProps } from '@/lib/page';
import { entityRow } from '@/lib/rows';
import { Head } from '@/components/layout';

export const metadata: Metadata = { title: 'All entities' };
export default async function Entities({ params }: PageProps) {
  const { m } = await load(params);
  return <div className="page"><Head title="All entities">Companies, investors, people, plants, designs, agencies and rounds. Every one has its own profile.</Head><EntityTable rows={m.E.filter(e => e.entity_type !== 'stage').map(e => entityRow(m, e))} /></div>;
}
