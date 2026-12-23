import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FlowColumns } from '@/components/graph/views';
import { Ent } from '@/components/ui';
import { homeOf } from '@/industries';
import { ent } from '@/lib/ent';
import { fmtDate } from '@/lib/format';
import { newsAbout, reach, storyKey, storyOf } from '@/lib/news';
import { load, onFirstVisit, type PageProps } from '@/lib/page';
import { Cell, Grid, Head, Section } from '@/components/layout';

type Props = PageProps<{ key: string }>;
export const generateStaticParams = onFirstVisit;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { m, p } = await load(params), x = storyOf(m, p.key);
  return { title: x ? x.point ?? x.title : 'News' };
}

/** One story as a graph: who it is about, and one step out from them. */
export default async function Story({ params }: Props) {
  const { m, p, base } = await load(params), x = storyOf(m, p.key);
  if (!x) notFound();
  const r = reach(m, x), left = [...r.gov, ...r.feeds], side = [...r.rivals, ...r.partners];
  const columns = [{ id: 'feeds', title: r.gov.length ? 'Regulates, funds or supplies' : 'Supplies them', ids: left }, { id: 'who', title: 'In the news', ids: r.who }, { id: 'buys', title: 'Buys from them', ids: r.buys }, { id: 'side', title: 'Competes or partners', ids: side }].filter(c => c.ids.length);
  const about = new Set(x.about), col = new Map(columns.flatMap(c => c.ids.map(id => [id, c.id] as const))), g = m.subgraph(col.keys());
  const edges = g.edges.filter(e => (about.has(e.from) || about.has(e.to)) && m.R.find(q => q.id === e.id)?.modality !== 'historical');
  const rows = Math.max(...columns.map(c => c.ids.length));
  const more = [...new Map(r.who.flatMap(id => newsAbout(m, id)).filter(n => n.url !== x.url).map(n => [n.url, n])).values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const lists = ([['Buys from them', r.buys], ['Supplies them', r.feeds], ['Competes with them', r.rivals], ['Partners with them', r.partners]] as const).filter(l => l[1].length);
  return (
    <div className="page">
      <Head title={x.point ?? x.title} crumb={<><Link className="link" href={homeOf(m.ind.slug)}>Overview</Link> <span>News, {fmtDate(x.date)}</span></>} />
      <Grid cols={2}>
        <Cell>
          <h2>In the news</h2>
          <div className="stack">{x.about.map(id => <div key={id}><Ent {...ent(m, id)} />{m.get(id).description && <p className="xs muted">{m.get(id).description}</p>}</div>)}</div>
        </Cell>
        <Cell>
          <h2>{x.so?.length ? 'What it could mean' : 'Who it could reach'}</h2>
          {x.so?.length ? <ul className="plain">{x.so.map(s => <li key={s}>{s}</li>)}</ul>
            : lists.length ? <dl className="kv">{lists.map(([name, ids]) => <div key={name} style={{ display: 'contents' }}><dt>{name}</dt><dd>{ids.slice(0, 6).map(id => m.nodeById.get(id)!.short).join(', ')}{ids.length > 6 && ` and ${ids.length - 6} more`}</dd></div>)}</dl> : <p className="muted">No deals on file with anyone else yet.</p>}
        </Cell>
      </Grid>
      {edges.length > 0 && <Section title="Who it reaches" note="One step out through the deals on file. Click a name to see its own links.">
        <FlowColumns nodes={g.nodes} edges={edges} columns={columns} gap={150} height={Math.min(900, Math.max(320, rows * 38 + 90))} />
      </Section>}
      {more.length > 0 && <Section title="Also in the news"><ul className="rows">{more.map(n => <li className="ev" key={n.url}><span className="d num">{fmtDate(n.date)}</span><Link className="link" prefetch={false} href={`${base}/news/${storyKey(n)}`}>{n.point ?? n.title}</Link></li>)}</ul></Section>}
      <p className="small muted">Source: <a className="link" href={x.url} target="_blank" rel="noreferrer">{x.title}</a>, {x.publisher}</p>
    </div>
  );
}
