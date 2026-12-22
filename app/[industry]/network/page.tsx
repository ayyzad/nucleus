import type { Metadata } from 'next';
import { NetworkExplorer } from '@/components/graph/NetworkExplorer';
import { load, type PageProps } from '@/lib/page';

export const metadata: Metadata = { title: 'Network' };
export default async function Network({ params }: PageProps) {
  const { m } = await load(params);
  return <><h1 className="sr">Network</h1><NetworkExplorer full view="force" nodes={m.nodes} edges={m.edges} /></>;
}
