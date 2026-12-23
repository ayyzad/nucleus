import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SrcCell } from '@/components/blocks';
import { Ent } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate, human, relHuman } from '@/lib/format';
import { chainRead, unnamed } from '@/lib/invest';
import { load, type PageProps } from '@/lib/page';
import { Cell, Grid, Head, Section, Many } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';

export const metadata: Metadata = { title: 'Open questions' };
const RANK = { high: 0, medium: 1, low: 2 };

export default async function Research({ params }: PageProps) {
  const { m, base } = await load(params);
  const subj = (ids: string[]) => <Many>{ids.filter(id => m.byId.has(id) && m.get(id).entity_type !== 'stage').map(id => <Ent key={id} {...ent(m, id)} />)}</Many>;
  const gaps = [...m.kb.open_gaps].sort((a, b) => RANK[a.priority] - RANK[b.priority]);
  const claims = [...m.kb.unverified_claims].sort((a, b) => RANK[a.priority] - RANK[b.priority]);
  const late = m.events.filter(e => e.phase === 'overdue');
  const noListing = m.nodes.filter(n => n.type === 'company' && !n.ticker && m.get(n.id).status.ownership_status === 'unknown').sort((a, b) => b.deg - a.deg);
  const weak = m.R.filter(r => r.confidence === 'low');
  const unlinked = chainRead(m).flatMap(s => s.members.filter(x => x.presence === 'role').map(x => ({ id: x.id, stage: s.name })));
  const nobody = unnamed(m).nobody;
  const job = (title: string, note: string, body: ReactNode) => <Cell flush title={title}><p className="muted small">{note}</p>{body}</Cell>;
  return (
    <div className="page">
      <Head title="Open questions">What the sources do not settle yet, in the order worth chasing.</Head>
      <Section title={`Questions to answer (${gaps.length})`}>
        <Table><thead><HeadRow><th>Priority</th><th>Topic</th><th>Question</th><th>About</th></HeadRow></thead><tbody>{gaps.map(g => <Row key={g.id} id={g.id}><td>{human(g.priority)}</td><td><b>{g.topic}</b><div className="xs muted">{human(g.category)}</div></td><td className="wide">{g.research_question}</td><td className="wide">{subj(g.subject_ids)}</td></Row>)}</tbody></Table>
      </Section>
      <Section title={`Claims to verify (${claims.length})`} note="Seen in a source but not confirmed. They are not counted anywhere else on the site.">
        <Table><thead><HeadRow><th>Priority</th><th>Claim</th><th>How to check it</th><th>About</th></HeadRow></thead><tbody>{claims.map(c => <Row key={c.id}><td>{human(c.priority)}</td><td className="wide">{c.claim}</td><td className="wide muted">{c.verification_action}</td><td className="wide">{subj(c.subject_ids)}</td></Row>)}</tbody></Table>
      </Section>
      <Section title="Gaps in the data itself" note="Found by checking the file, not written by hand. The Ask page can look for the answers and add them with sources.">
        <Grid cols={2}>
          {job(`Targets whose date has passed (${late.length})`, 'Find out whether these happened.', <ul className="rows">{late.map(e => <li key={e.id} className="ev"><span className="d num">{fmtDate(e.start, e.precision)}</span><div><Ent {...ent(m, e.entity)} /><p>{e.label}</p></div></li>)}</ul>)}
          {job(`Investors with nobody named (${nobody.length})`, 'No source found so far says who at the firm is behind the investment.', nobody.length ? <div className="tags ents">{nobody.map(id => <Ent key={id} {...ent(m, id, true)} />)}</div> : <p className="empty">None.</p>)}
          {job(`Companies whose ownership is not recorded (${noListing.length})`, 'Some of these may trade publicly. Until a ticker is added they show as having none.', noListing.length ? <div className="tags ents">{noListing.map(n => <Ent key={n.id} {...ent(m, n.id, true)} />)}</div> : <p className="empty">None.</p>)}
          {job(`Low-confidence links (${weak.length})`, 'Backed by weaker sources. Confirm before leaning on them.', weak.length ? <ul className="rows">{weak.slice(0, 24).map(r => <li key={r.id}><span><Ent {...ent(m, r.from_id, true)} /> <span className="muted">{relHuman(r.type)}</span> <Ent {...ent(m, r.to_id, true)} /></span><SrcCell m={m} ids={r.sources} /></li>)}{weak.length > 24 && <li><Link className="link" href={`${base}/links?conf=low`}>All {weak.length}</Link></li>}</ul> : <p className="empty">None.</p>)}
          {job(`Players with a role but no linked step (${unlinked.length})`, 'Tagged as working at a step, with no sourced link that says so.', <ul className="rows">{unlinked.map(x => <li key={x.id} className="rank"><Ent {...ent(m, x.id)} /><span className="muted">{x.stage}</span></li>)}</ul>)}
        </Grid>
      </Section>
    </div>
  );
}
