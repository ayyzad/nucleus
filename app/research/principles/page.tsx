import type { Metadata } from 'next';
import { Top } from '@/components/explore/Library';
import { Cell, Grid } from '@/components/layout';
import { desk } from '@/lib/desk/page';

export const metadata: Metadata = { title: 'Principles' };

export default async function Principles() {
  const m = await desk('/principles'), { picture, principles } = m.d.compass;
  return (
    <div className="page">
      <Top m={m} at="principles" title="Principles">{picture} They are general and slow to change, and they guide where we look, not what we buy.</Top>
      <Grid cols={2} className="even">{principles.map(p => <Cell key={p.id}><h3>{p.says}</h3>{p.how && <p className="muted">{p.how}</p>}</Cell>)}</Grid>
    </div>
  );
}
