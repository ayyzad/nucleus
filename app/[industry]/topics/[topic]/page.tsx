import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DealList, EventList, GapList } from '@/components/blocks';
import { NetworkExplorer } from '@/components/graph/NetworkExplorer';
import { Badge, Ent, Srcs, Stat } from '@/components/ui';
import { ent } from '@/lib/ent';
import { human } from '@/lib/format';
import { deals, peopleRows } from '@/lib/invest';
import { load, onFirstVisit, type PageProps } from '@/lib/page';
import { Cell, Grid, Head, Section } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';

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
      <Grid cols="stats"><Stat v={t.core.length} l="entities in the topic" /><Stat v={core.filter(n => n.ticker).length} l="listed" /><Stat v={t.rels.length} l="links" /><Stat v={up.length} l="dates ahead" /><Stat v={sources.length} l="sources" /></Grid>
      <NetworkExplorer about nodes={g.nodes} edges={edges} view={t.core.length > 60 ? 'chain' : 'force'} height={600} />
      <Section title="Entities">
        <Table><thead><HeadRow><th>Name</th><th>Type</th><th>Country</th><th>What it does</th><th>Status</th><th className="r">Links</th></HeadRow></thead>
          <tbody>{core.map(n => <Row key={n.id}><td><Ent {...ent(m, n.id)} /></td><td className="muted nowrap">{human(n.type)}</td><td>{n.cc ?? <span className="none">–</span>}</td><td className="wide muted">{n.desc ?? <span className="none">–</span>}</td><td className="nowrap"><Badge v={n.op} /></td><td className="r num" data-l="Links">{n.deg}</td></Row>)}</tbody></Table>
      </Section>
      <Grid as="section" cols={3}>
        <Cell flush title="Dates ahead"><EventList m={m} rows={up} limit={10} empty="Nothing dated ahead for this topic." /></Cell>
        <Cell flush title="Latest developments"><EventList m={m} rows={past} limit={8} /></Cell>
        <Cell flush title="Money"><DealList m={m} rows={money} limit={10} />
          {people.length > 0 && <><div className="cell-h"><h2>People</h2></div><ul className="rows">{people.slice(0, 8).map(x => <li key={x.id}><Ent {...ent(m, x.id)} /></li>)}</ul></>}</Cell>
      </Grid>
      {gaps.length > 0 && <Grid as="section"><Cell flush title="Open questions"><GapList m={m} gaps={gaps} /></Cell></Grid>}
      <Section title={`Sources (${sources.length})`}><ul className="small srcs">{m.src(sources).map(s => <li key={s.id}><Srcs items={[s]} /><span className="muted">{s.title ?? s.publisher}</span></li>)}</ul></Section>
    </div>
  );
}
