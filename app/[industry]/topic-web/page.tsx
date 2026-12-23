import type { Metadata } from 'next';
import { FindButton } from '@/components/FlowChain';
import { TopicWeb } from '@/components/TopicWeb';
import { flowData } from '@/lib/flow';
import { load, type PageProps } from '@/lib/page';
import { Head } from '@/components/layout';

export const metadata: Metadata = { title: 'Topic web' };
export default async function Web({ params }: PageProps) {
  const { m } = await load(params), d = flowData(m);
  return (
    <div className="page">
      <Head title="Topic web" side={<FindButton />}>Everyone tied to a topic: who supplies, funds, licenses, partners and competes.</Head>
      {d.topics.length ? <TopicWeb d={d} /> : <p className="empty">No topic has enough players to draw yet.</p>}
    </div>
  );
}
