import type { Metadata } from 'next';
import { LinkTable } from '@/components/tables';
import { load, type PageProps } from '@/lib/page';
import { linkRow } from '@/lib/rows';
import { Head } from '@/components/layout';

export const metadata: Metadata = { title: 'Links' };
export default async function Links({ params }: PageProps) {
  const { m } = await load(params);
  return <div className="page"><Head title="Links">Every sourced relationship: who supplies, owns, funds, licenses or employs whom, how certain it is, and where it comes from.</Head><LinkTable rows={m.R.map(r => linkRow(m, r))} /></div>;
}
