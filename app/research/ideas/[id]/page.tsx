import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Facts, factsOf, money, Stands, Things, Verdict, VERDICTS } from '@/components/desk/bits';
import { Cell, Grid, Head, Section } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { Stat } from '@/components/ui';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { id } = await params; return { title: (await desk(`/ideas/${id}`)).idea.get(id)?.title }; }

export default async function One({ params }: P) {
  const { id } = await params, m = await desk(`/ideas/${id}`), i = m.idea.get(id);
  if (!i) notFound();
  const lead = i.lead ? m.lead.get(i.lead) : undefined, beliefs = m.d.compass.beliefs.filter(b => i.beliefs.includes(b.id)), pick = m.d.score?.picks.find(p => p.idea === i.id);
  const said = m.d.calls.flatMap(c => c.would.filter(w => w.idea === i.id).map(w => ({ c, w })));
  return (
    <div className="page">
      <Head title={i.title} crumb={<><Link href={`${DESK}/ideas`}>Ideas</Link><Verdict v={i.verdict} /><span>{fmtDate(i.since)}</span></>}>{i.claim}</Head>
      {i.held && i.held.length > 0 && <div className="notice"><b>Why it is not a candidate.</b> {i.held.join(' ')}</div>}
      <Grid cols="stats">
        {i.price && <Stat v={money(i.price)} l="price when written" when={fmtDate(i.price.on)} />}{i.decide && <Stat v={fmtDate(i.decide)} l="decide by" />}
        {i.next && <Stat v={fmtDate(i.next.on)} l={i.next.what} when={i.next.guess ? 'our estimate of the date' : undefined} />}<Stat v={`${i.for.length} / ${i.against.length}`} l="facts for and against" />
        {pick && <Stat v={pick.change === undefined ? 'New' : `${pick.change > 0 ? '+' : ''}${Math.round(pick.change)}%`} l={pick.change === undefined ? 'in the track record' : 'since we wrote it down'} when={pick.similar === undefined ? pick.state : `similar stocks ${pick.similar > 0 ? '+' : ''}${Math.round(pick.similar)}%`} />}
      </Grid>
      {(i.company || i.needs.length > 0) && <Grid cols={2} className="even">{i.company && <Cell title="Company"><Things m={m} ids={[i.company]} /></Cell>}{i.needs.length > 0 && <Cell title="Rests on these needs"><Things m={m} ids={i.needs} /></Cell>}</Grid>}
      <Grid cols={2} className="even">
        <Cell flush title="For it"><Facts facts={factsOf(m, i.for)} /></Cell><Cell flush title="Against it"><Facts facts={factsOf(m, i.against)} /></Cell>
      </Grid>
      <Grid cols={2} className="even">
        <Cell flush title="What the market thinks" note={i.agreed ? 'Most of the market already believes this.' : undefined}><Facts facts={factsOf(m, i.market)} empty="No view on file." /></Cell>
        <Cell title="What the price asks for">{i.worth ? <p>{i.worth}</p> : <p className="muted">No sum on file.</p>}{i.leader && <><h3 className="sub">Who runs it</h3><p><b>{i.leader.name}.</b> {i.leader.grade}. {i.leader.why}</p></>}</Cell>
      </Grid>
      {i.breaks.length > 0 && <Section title="What would prove it wrong" note="Written down beforehand, so we cannot talk our way out of it."><Table><thead><HeadRow><th>If this happens</th><th>By</th></HeadRow></thead><tbody>{i.breaks.map((b, n) => <Row key={n}><td className="wide">{b.what}</td><td className="num nowrap">{fmtDate(b.by)}</td></Row>)}</tbody></Table></Section>}
      {i.act.length > 0 && <Section title={i.verdict === 'candidate' ? 'What would make us act' : 'What would change our mind'}><Grid><Cell><ul className="plain">{i.act.map((a, n) => <li key={n}>{a}</li>)}</ul></Cell></Grid></Section>}
      {i.since_then && i.since_then.length > 0 && <Section title="What came later"><Grid><Cell flush><ul className="rows">{i.since_then.map((x, n) => <li className="ev" key={n}><span className="d num">{fmtDate(x.on)}</span><div><span className={`badge b-${x.how === 'helps' ? 'pos' : 'neg'}`}>{x.how === 'helps' ? 'Helps' : 'Hurts'}</span><p>{x.why}</p></div></li>)}</ul></Cell></Grid></Section>}
      {said.length > 0 && <Section title="Forecasts by others that would move it" note="Not our views. Each one is followed until its date."><Grid><Cell flush><ul className="rows">{said.map(({ c, w }) => <li key={c.id}><p className="up"><span className={`badge b-${w.how === 'helps' ? 'pos' : 'neg'}`}>{w.how === 'helps' ? 'Would help' : 'Would hurt'}</span> <Link className="link" href={`${DESK}/forecasts/${c.id}`}>{c.says}</Link> <Stands c={c} /></p>{w.why && <p className="muted">{w.why}.</p>}</li>)}</ul></Cell></Grid></Section>}
      {i.asks.length > 0 && <Section title="The questions we ask of every idea"><Grid cols={2} className="even">{i.asks.map((x, n) => <Cell key={n}><h3>{x.q}</h3><p className="muted">{x.a}</p></Cell>)}</Grid></Section>}
      {(lead || beliefs.length > 0) && <Section title="Where it comes from"><Grid cols={2} className="even">{lead && <Cell title="Lead"><p>{lead.claim}</p><Link className="link small" href={`${DESK}/ideas#${lead.id}`}>{lead.title}</Link></Cell>}{beliefs.length > 0 && <Cell title="Beliefs it rests on"><ul className="plain">{beliefs.map(b => <li key={b.id}><Link className="link" href={`${DESK}/principles#${b.id}`}>{b.says}</Link> <span className="muted">{b.standing}</span></li>)}</ul></Cell>}</Grid></Section>}
      <p className="muted small">{VERDICTS[i.verdict].means} Research notes, not advice.</p>
    </div>
  );
}
