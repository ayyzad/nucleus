import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Head, Section, SrcCell } from '@/components/blocks';
import { Ent } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate, human, relHuman } from '@/lib/format';
import { chainRead, unnamed } from '@/lib/invest';
import { load, type PageProps } from '@/lib/page';

export const metadata: Metadata = { title: 'Open questions' };
const RANK = { high: 0, medium: 1, low: 2 };

export default async function Research({ params }: PageProps) {
  const { m, base } = await load(params);
  const subj = (ids: string[]) => <div className="tags ents">{ids.filter(id => m.byId.has(id) && m.get(id).entity_type !== 'stage').map(id => <Ent key={id} {...ent(m, id)} />)}</div>;
  const gaps = [...m.kb.open_gaps].sort((a, b) => RANK[a.priority] - RANK[b.priority]);
  const claims = [...m.kb.unverified_claims].sort((a, b) => RANK[a.priority] - RANK[b.priority]);
  const late = m.events.filter(e => e.phase === 'overdue');
  const noListing = m.nodes.filter(n => n.type === 'company' && !n.ticker && m.get(n.id).status.ownership_status === 'unknown').sort((a, b) => b.deg - a.deg);
  const weak = m.R.filter(r => r.confidence === 'low');
  const unlinked = chainRead(m).flatMap(s => s.members.filter(x => x.presence === 'role').map(x => ({ id: x.id, stage: s.name })));
  const nobody = unnamed(m).nobody;
  const job = (title: string, note: string, body: ReactNode) => <div className="cell flush"><div className="cell-h"><h2>{title}</h2></div><p className="muted small" style={{ padding: '0 20px 12px' }}>{note}</p>{body}</div>;
  return (
    <div className="page">
      <Head title="Open questions">What the sources do not settle yet, in the order worth chasing.</Head>
      <Section title={`Questions to answer (${gaps.length})`}>
        <div className="tw"><table><thead><tr><th>Priority</th><th>Topic</th><th>Question</th><th>About</th></tr></thead><tbody>{gaps.map(g => <tr key={g.id} id={g.id}><td>{human(g.priority)}</td><td style={{ minWidth: 170 }}><b style={{ fontWeight: 600 }}>{g.topic}</b><div className="xs muted">{human(g.category)}</div></td><td className="wide">{g.research_question}</td><td className="wide">{subj(g.subject_ids)}</td></tr>)}</tbody></table></div>
      </Section>
      <Section title={`Claims to verify (${claims.length})`} note="Seen in a source but not confirmed. They are not counted anywhere else on the site.">
        <div className="tw"><table><thead><tr><th>Priority</th><th>Claim</th><th>How to check it</th><th>About</th></tr></thead><tbody>{claims.map(c => <tr key={c.id}><td>{human(c.priority)}</td><td className="wide">{c.claim}</td><td className="wide muted">{c.verification_action}</td><td>{subj(c.subject_ids)}</td></tr>)}</tbody></table></div>
      </Section>
      <Section title="Gaps in the data itself" note="Found by checking the file, not written by hand. The Ask page can look for the answers and add them with sources.">
        <div className="cells c2">
          {job(`Targets whose date has passed (${late.length})`, 'Find out whether these happened.', <ul className="rows">{late.map(e => <li key={e.id} className="ev"><span className="d num">{fmtDate(e.start, e.precision)}</span><div><Ent {...ent(m, e.entity)} /><p>{e.label}</p></div></li>)}</ul>)}
          {job(`Investors with nobody named (${nobody.length})`, 'No source found so far says who at the firm is behind the investment.', nobody.length ? <div className="tags ents" style={{ padding: '0 20px 18px' }}>{nobody.map(id => <Ent key={id} {...ent(m, id, true)} />)}</div> : <p className="empty">None.</p>)}
          {job(`Companies whose ownership is not recorded (${noListing.length})`, 'Some of these may trade publicly. Until a ticker is added they show as having none.', noListing.length ? <div className="tags ents" style={{ padding: '0 20px 18px' }}>{noListing.map(n => <Ent key={n.id} {...ent(m, n.id, true)} />)}</div> : <p className="empty">None.</p>)}
          {job(`Low-confidence links (${weak.length})`, 'Backed by weaker sources. Confirm before leaning on them.', weak.length ? <ul className="rows">{weak.slice(0, 24).map(r => <li key={r.id}><span><Ent {...ent(m, r.from_id, true)} /> <span className="muted">{relHuman(r.type)}</span> <Ent {...ent(m, r.to_id, true)} /></span><SrcCell m={m} ids={r.sources} /></li>)}{weak.length > 24 && <li><Link className="link" href={`${base}/links?conf=low`}>All {weak.length}</Link></li>}</ul> : <p className="empty">None.</p>)}
          {job(`Players with a role but no linked step (${unlinked.length})`, 'Tagged as working at a step, with no sourced link that says so.', <ul className="rows">{unlinked.map(x => <li key={x.id} className="rank"><Ent {...ent(m, x.id)} /><span className="muted">{x.stage}</span></li>)}</ul>)}
        </div>
      </Section>
    </div>
  );
}
