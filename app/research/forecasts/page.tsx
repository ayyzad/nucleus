import type { Metadata } from 'next';
import Link from 'next/link';
import { Stands } from '@/components/desk/bits';
import { Grid, Head, Section } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { Ent, Stat } from '@/components/ui';
import { entOf } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

export const metadata: Metadata = { title: 'Others’ forecasts' };

export default async function Forecasts() {
  const m = await desk('/forecasts'), all = m.d.calls, open = all.filter(c => c.result === 'open'), by = [...new Set(all.map(c => `${c.who} ${c.made}`))];
  return (
    <div className="page">
      <Head title="Others’ forecasts">What other people say will happen, and by when. These are not our views. Each one has a test for right and wrong, written before its date, and the evidence for and against it so far.</Head>
      {all.length === 0 ? <p className="empty">No forecasts on file.</p> : <Grid cols="stats"><Stat v={open.length} l="still open" /><Stat v={open.filter(c => c.standing === 'for').length} l="lean true so far" /><Stat v={open.filter(c => c.standing === 'against').length} l="lean false so far" /><Stat v={open.filter(c => c.standing === 'mixed' || c.standing === 'early').length} l="mixed or too early" /></Grid>}
      {by.map(k => {
        const rows = all.filter(c => `${c.who} ${c.made}` === k).sort((a, b) => (a.n ?? 0) - (b.n ?? 0)), [first] = rows;
        return (
          <Section key={k} title={<Ent {...entOf(m, first.who)} />} note={`Made on ${fmtDate(first.made)}. How each one stands is our reading of the evidence.`}>
            <Table><thead><HeadRow><th>Forecast</th><th>So far</th><th>Why we read it so</th><th className="r">For / against</th><th>By</th></HeadRow></thead>
              <tbody>{rows.map(c => <Row key={c.id}><td className="subj wide"><Link className="head-l" href={`${DESK}/forecasts/${c.id}`}>{c.says}</Link></td><td><Stands c={c} /></td><td className="wide muted">{c.why}</td><td className="r num" data-l="For / against">{c.for.length} / {c.against.length}</td><td className="num nowrap">{fmtDate(c.by)}</td></Row>)}</tbody></Table>
          </Section>
        );
      })}
    </div>
  );
}
