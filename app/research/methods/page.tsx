import type { Metadata } from 'next';
import Link from 'next/link';
import { Result } from '@/components/desk/bits';
import { MethodsTable } from '@/components/desk/tables';
import { Grid, Head } from '@/components/layout';
import { Stat } from '@/components/ui';
import { desk } from '@/lib/desk/page';
import { DESK } from '@/lib/nav';

export const metadata: Metadata = { title: 'Methods' };

export default async function Methods() {
  const { d } = await desk('/methods'), n = (r: string) => d.methods.filter(m => m.result === r).length;
  return (
    <div className="page">
      <Head title="Methods">Ways of working with market data, each with its formula, how to test it, where it goes wrong and what our own test found. Most were collected from <Link className="link" href={`${DESK}/videos`}>{d.videos.length} short videos</Link>.</Head>
      <Grid cols="stats">{(['holds', 'partly', 'fails'] as const).map(r => <Stat key={r} v={n(r)} l={<Result v={r} />} />)}<Stat v={d.methods.length} l="methods in all" /></Grid>
      <MethodsTable rows={d.methods.map(x => ({ id: x.id, name: x.name, topic: x.topic, use: x.use, result: x.result ?? null, videos: x.videos.length }))} />
    </div>
  );
}
