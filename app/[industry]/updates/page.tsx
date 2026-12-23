import type { Metadata } from 'next';
import Link from 'next/link';
import { Ent, Srcs } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate, human, relHuman } from '@/lib/format';
import { load, type PageProps } from '@/lib/page';
import { Reveal } from '@/components/controls';
import { Grid, Head, Section } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';

export const metadata: Metadata = { title: 'Updates' };
const FROM = { research: 'Research', check: 'Scheduled check', ask: 'Ask page', auto: 'Automatic research' };

export default async function Updates({ params }: PageProps) {
  const { m, ind, base } = await load(params), { log } = ind;
  return (
    <div className="page">
      <Head title="Updates">Every change made to the data, newest first, with what it was before and the sources behind it.</Head>
      <Section title={`Changes to the data (${log.changes.length})`}>
        {log.changes.length ? <Grid>{log.changes.map(c => {
          const es = c.touched.entities.filter(id => m.nodeById.has(id)), ls = c.touched.links.flatMap(id => m.R.find(r => r.id === id) ?? []);
          return (
            <Reveal className="cell saved" key={c.id} id={c.id} head={<><span className="num muted small">{fmtDate(c.at.slice(0, 10))}</span><b>{c.title}</b><span className="muted small">{FROM[c.origin]}, {es.length} {es.length === 1 ? 'entry' : 'entries'}, {ls.length} {ls.length === 1 ? 'link' : 'links'}, {c.touched.sources.length} new {c.touched.sources.length === 1 ? 'source' : 'sources'}</span></>}>
              <p className="muted small">{c.note}</p>
              {c.fields.length > 0 && <Table><thead><HeadRow><th>Entry</th><th>What</th><th>Was</th><th>Now</th></HeadRow></thead><tbody>{c.fields.map((f, i) => <Row key={i}><td>{m.nodeById.has(f.entity) ? <Ent {...ent(m, f.entity)} /> : f.entity}</td><td>{human(f.field.split('.').at(-1)!)}</td><td className="wide muted" data-l="Was">{f.from ?? '–'}</td><td className="wide" data-l="Now">{f.to ?? '–'}</td></Row>)}</tbody></Table>}
              {c.removed.map(r => <p key={r.id} className="small">Removed: {m.nodeById.get(r.from)?.name ?? r.from} {relHuman(r.type)} {m.nodeById.get(r.to)?.name ?? r.to}. <span className="muted">{r.why}</span></p>)}
              {ls.length > 0 && <><Table><thead><HeadRow><th>Link</th><th>Detail</th><th>Sources</th></HeadRow></thead><tbody>{ls.slice(0, 60).map(r => <Row key={r.id}><td><Ent {...ent(m, r.from_id)} /> <span className="muted">{relHuman(r.type)}</span> <Ent {...ent(m, r.to_id)} /></td><td className="muted wide">{[r.properties.role_title, r.properties.is_lead ? 'Lead' : null, r.properties.ownership_pct != null ? `${r.properties.ownership_pct}%` : null, m.scopeNote(r)].filter(Boolean).join(', ')}</td><td><Srcs items={m.src(r.sources)} max={3} /></td></Row>)}</tbody></Table>{ls.length > 60 && <p className="empty">And {ls.length - 60} more, all on the <Link className="link" href={`${base}/links`}>links page</Link>.</p>}</>}
              {es.length > 0 && <div className="tags ents">{es.map(id => <Ent key={id} {...ent(m, id)} />)}</div>}
              {c.answered.length > 0 && <p className="small">Settled: {c.answered.map(a => a.topic).join('; ')}</p>}
            </Reveal>);
        })}</Grid> : <p className="empty">No changes yet.</p>}
      </Section>
    </div>
  );
}
