import type { Metadata } from 'next';
import { NetworkExplorer } from '@/components/graph/NetworkExplorer';
import { desk } from '@/lib/desk/page';

export const metadata: Metadata = { title: 'Network' };
export default async function Network() {
  const { nodes, edges } = await desk('/network');
  return <><h1 className="sr">Network</h1><NetworkExplorer full view="force" nodes={nodes} edges={edges} /></>;
}
