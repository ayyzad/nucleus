import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DealList, EventList, GapList, Head, Section } from '@/components/blocks';
import { NetworkExplorer } from '@/components/graph/NetworkExplorer';
import { Badge, Ent, Srcs, Stat } from '@/components/ui';
import { ent } from '@/lib/ent';
import { human } from '@/lib/format';
import { deals, peopleRows } from '@/lib/invest';
import { load, onFirstVisit, type PageProps } from '@/lib/page';

type P = PageProps<{ topic: string }>;
export const generateStaticParams = onFirstVisit;
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { m, p } = await load(params);
  return { title: m.topicById.get(p.topic)?.name };
}

export default async function TopicPage({ params }: P) {
  const { m, base, p } = await load(params);
  const t = m.topicById.get(p.topic);
  if (!t) notFound();
  const at = m.topics.indexOf(t), prev = m.topics[at - 1], next = m.topics[at + 1];
  const g = m.subgraph(t.reach);
  // links between two neighbours are outside the topic
  const edges = g.edges.filter(e => t.coreSet.has(e.from) || t.coreSet.has(e.to));
  const up = m.events.filter(e => t.coreSet.has(e.entity) && e.phase !== 'past').sort((a, b) => a.end.localeCompare(b.end));
  const past = m.past.filter(e => t.coreSet.has(e.entity));
  const money = deals(m).filter(d => t.coreSet.has(d.recipient) || (d.entity && t.coreSet.has(d.entity)));
  const people = peopleRows(m).filter(x => t.coreSet.has(x.id) || x.posts.some(q => q.now && t.coreSet.has(q.org))).sort((a, b) => +b.runs - +a.runs);
  const gaps = m.kb.open_gaps.filter(x => x.subject_ids.some(id => t.coreSet.has(id)));
  const sources = [...new Set([...t.core.flatMap(id => m.get(id).sources), ...t.rels.flatMap(r => r.sources)])];
  const core = t.core.map(id => m.nodeById.get(id)!).sort((a, b) => +!!b.ticker - +!!a.ticker || b.deg - a.deg);
  return (
    <div className="page">
      <Head title={t.name} crumb={<><Link href={`${base}/topics`}>Topics</Link><span>{t.group}</span></>} side={<>{prev && <Link className="btn" href={`${base}/topics/${prev.id}`}>← {prev.name}</Link>}{next && <Link className="btn" href={`${base}/topics/${next.id}`}>{next.name} →</Link>}</>}>{t.blurb}</Head>
      <div className="cells stats"><Stat v={t.core.length} l="entities in the topic" /><Stat v={core.filter(n => n.ticker).length} l="listed" /><Stat v={t.rels.length} l="links" /><Stat v={up.length} l="dates ahead" /><Stat v={sources.length} l="sources" /></div>
      <NetworkExplorer nodes={g.nodes} edges={edges} view={t.core.length > 60 ? 'chain' : 'force'} height={600} />
      <Section title="Entities">
        <div className="tw"><table><thead><tr><th>Name</th><th>Type</th><th>Country</th><th>What it does</th><th>Status</th><th className="r">Links</th></tr></thead>
          <tbody>{core.map(n => <tr key={n.id}><td><Ent {...ent(m, n.id)} /></td><td className="muted nowrap">{human(n.type)}</td><td>{n.cc ?? <span className="none">–</span>}</td><td className="wide muted">{n.desc ?? <span className="none">No description</span>}</td><td className="nowrap"><Badge v={n.op} /></td><td className="r num">{n.deg}</td></tr>)}</tbody></table></div>
      </Section>
      <section className="cells c3">
        <div className="cell flush"><div className="cell-h"><h2>Dates ahead</h2></div><EventList m={m} rows={up} limit={10} empty="Nothing dated ahead for this topic." /></div>
        <div className="cell flush"><div className="cell-h"><h2>Latest developments</h2></div><EventList m={m} rows={past} limit={8} /></div>
        <div className="cell flush"><div className="cell-h"><h2>Money</h2></div><DealList m={m} rows={money} limit={10} />
          {people.length > 0 && <><div className="cell-h" style={{ padding: '18px 20px 0' }}><h2>People</h2></div><ul className="rows">{people.slice(0, 8).map(x => <li key={x.id}><Ent {...ent(m, x.id)} /></li>)}</ul></>}</div>
      </section>
      {gaps.length > 0 && <section className="cells"><div className="cell flush"><div className="cell-h"><h2>Open questions</h2></div><GapList m={m} gaps={gaps} /></div></section>}
      <Section title={`Sources (${sources.length})`}><ul className="small" style={{ columns: '340px', columnGap: 28 }}>{m.src(sources).map(s => <li key={s.id} style={{ breakInside: 'avoid', padding: '4px 0' }}><Srcs items={[s]} /><span className="muted">{s.title ?? s.publisher}</span></li>)}</ul></Section>
    </div>
  );
}
