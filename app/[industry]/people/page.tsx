import type { Metadata } from 'next';
import { Head, Section } from '@/components/blocks';
import { FlowColumns } from '@/components/graph/views';
import { PeopleTable } from '@/components/tables';
import { Stat } from '@/components/ui';
import { peopleRows } from '@/lib/invest';
import { load, type PageProps } from '@/lib/page';
import { peopleTable } from '@/lib/rows';

export const metadata: Metadata = { title: 'People' };
export default async function People({ params }: PageProps) {
  const { m } = await load(params);
  const all = peopleRows(m);
  // only a career with a past employer on file has something to trace
  const moved = all.filter(r => r.posts.some(p => !p.now && !p.board));
  const ids = moved.map(r => r.id);
  const orgs = (now: boolean) => [...new Set(moved.flatMap(r => r.posts.filter(p => p.now === now && !p.board).map(p => p.org)))];
  const now = orgs(true), before = orgs(false).filter(o => !now.includes(o));
  const g = m.subgraph([...ids, ...now, ...before]);
  const inPeople = new Set(ids);
  const edges = g.edges.filter(e => inPeople.has(e.from) && e.type === 'WORKS_AT');
  // employers that sent more than one person into the industry
  const feeders = orgs(false).map(o => ({ o, who: moved.filter(r => r.posts.some(p => !p.now && !p.board && p.org === o)) })).filter(x => x.who.length > 1).sort((a, b) => b.who.length - a.who.length);
  return (
    <div className="page">
      <Head title="People">Founders, executives and investors: where they work, which deals they did, and what they back with their own money.</Head>
      {all.length > 0 && <div className="cells stats">
        <Stat v={all.filter(r => r.runs).length} l="run a company, lab or agency" /><Stat v={all.filter(r => r.deals.length).length} l="worked on a deal for a firm" />
        <Stat v={all.filter(r => r.own.length).length} l="invested their own money" /><Stat v={all.filter(r => r.posts.some(p => p.board && p.now)).length} l="sit on a board" />
      </div>}
      <Section title="Everyone on file">{all.length ? <PeopleTable rows={peopleTable(m)} /> : <p className="net empty">Nobody on file yet.</p>}</Section>
      {moved.length > 0 && <Section title="Where they came from, where they are" note={feeders.length ? `Shared past employers: ${feeders.map(x => `${m.get(x.o).name} (${x.who.map(w => m.get(w.id).name).join(', ')})`).join('; ')}.` : undefined}>
        <FlowColumns nodes={g.nodes} edges={edges} columns={[{ id: 'b', title: 'Before', ids: before }, { id: 'p', title: 'People', ids }, { id: 'n', title: 'Now', ids: now }]} gap={200} height={Math.min(900, Math.max(340, ids.length * 34 + 90))} />
      </Section>}
    </div>
  );
}
