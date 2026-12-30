import type { Metadata } from 'next';
import Link from 'next/link';
import { money, Things, ThingsCell, Verdict, VERDICTS } from '@/components/desk/bits';
import { Grid, Head, Many, Section, Stack } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { Stat } from '@/components/ui';
import { desk } from '@/lib/desk/page';
import type { Verdict as Said } from '@/lib/desk/types';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

export const metadata: Metadata = { title: 'Ideas' };

export default async function Ideas() {
  const m = await desk('/ideas'), { ideas, leads } = m.d.ideas, { questions } = m.d.compass, order = Object.keys(VERDICTS) as Said[];
  const sorted = [...ideas].sort((a, b) => b.since.localeCompare(a.since) || a.title.localeCompare(b.title)), used = new Set(ideas.map(i => i.lead));
  return (
    <div className="page">
      <Head title="Ideas">Every idea we wrote down, with the verdict it got. None of them is taken off the list later, so the <Link className="link" href={`${DESK}/track-record`}>track record</Link> counts the misses too.</Head>
      <Grid cols="stats">{order.map(v => <Stat key={v} v={ideas.filter(i => i.verdict === v).length} l={VERDICTS[v].name} when={VERDICTS[v].means} />)}</Grid>
      {order.map(v => ({ v, rows: sorted.filter(i => i.verdict === v) })).filter(x => x.rows.length).map(({ v, rows }) => (
        <Section key={v} title={VERDICTS[v].name}>
          <Table><thead><HeadRow><th>Idea</th><th>Company</th><th>What it says</th><th className="r">Price then</th><th>{v === 'candidate' ? 'Decide by' : 'Written'}</th><th>Next check</th></HeadRow></thead>
            <tbody>{rows.map(i => <Row key={i.id}><td className="subj wide"><Link className="head-l" href={`${DESK}/ideas/${i.id}`}>{i.title}</Link></td><td>{i.company ? <Things m={m} ids={[i.company]} /> : i.name ?? <span className="none">–</span>}</td><td className="wide muted">{i.claim}</td><td className="r num" data-l="Price then">{i.price ? money(i.price) : <span className="none">–</span>}</td><td className="num nowrap">{fmtDate((v === 'candidate' && i.decide) || i.since)}</td><td>{i.next ? <><span className="num">{fmtDate(i.next.on)}</span><div className="xs muted">{i.next.what}</div></> : <span className="none">–</span>}</td></Row>)}</tbody></Table>
        </Section>
      ))}
      {leads.length > 0 && <Section title="Leads" id="leads" note="Where the ideas came from, and threads we have not pulled on yet.">
        <Table><thead><HeadRow><th>Lead</th><th>What it says</th><th>Companies</th><th>Became</th><th>Date</th></HeadRow></thead>
          <tbody>{[...leads].sort((a, b) => b.on.localeCompare(a.on)).map(l => { const from = ideas.filter(i => i.lead === l.id); return (
            <Row key={l.id} id={l.id} wide={6} detail={<Stack>{l.fresh && <p><b>Why it is new.</b> {l.fresh}</p>}{l.stand && <p><b>Where it stands.</b> {l.stand}</p>}{l.next && <p><b>Next step.</b> {l.next}</p>}</Stack>}><td className="subj wide">{l.title}</td><td className="wide muted">{l.claim}</td><td><ThingsCell m={m} ids={l.companies} /></td><td>{used.has(l.id) ? <Many>{from.map(i => <Link key={i.id} href={`${DESK}/ideas/${i.id}`}><Verdict v={i.verdict} /></Link>)}</Many> : <span className="none">No idea yet</span>}</td><td className="num nowrap">{fmtDate(l.on)}</td></Row>); })}</tbody></Table>
      </Section>}
      {questions.length > 0 && <Section title="Questions still open" note="What we looked for and could not find."><Table><thead><HeadRow><th>Question</th><th>About</th></HeadRow></thead><tbody>{questions.map(q => <Row key={q.id}><td className="wide">{q.ask}</td><td><ThingsCell m={m} ids={q.about} /></td></Row>)}</tbody></Table></Section>}
    </div>
  );
}
