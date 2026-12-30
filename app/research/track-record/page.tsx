import type { Metadata } from 'next';
import Link from 'next/link';
import { Head, Grid, Section } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { Stat } from '@/components/ui';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

export const metadata: Metadata = { title: 'Track record' };
const pct = (v?: number) => (v === undefined ? <span className="none">–</span> : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`), price = (v: number, currency: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: v >= 1000 ? 0 : 2 }).format(v);

export default async function Track() {
  const m = await desk('/track-record'), s = m.d.score;
  if (!s) return <div className="page"><Head title="Track record">No picks have been scored yet.</Head></div>;
  const names = new Map(s.groups.map(g => [g.id, g.name])), order = s.groups.map(g => g.id);
  return (
    <div className="page">
      <Head title="Track record">{s.rule}</Head>
      <Grid cols="stats"><Stat v={s.verdict} l="verdict so far" when={`Prices to ${fmtDate(s.prices_to)}`} /><Stat v={`${s.finished} of ${s.needed}`} l="finished bets needed for a first verdict" /><Stat v={s.wins} l="wins so far" />{s.next && <Stat v={fmtDate(s.next.on)} l={s.next.what} />}</Grid>
      <Section title="By group" note="One bet is one theme in one quarter, so five picks on one theme count once. “Similar stocks” moved about as much and were about as large when the pick was written.">
        <Table><thead><HeadRow><th>Group</th><th>What it means</th><th className="r">Picks</th><th className="r">Bets</th><th className="r">Wins</th><th className="r">Typical change</th><th className="r">Similar stocks</th></HeadRow></thead>
          <tbody>{s.groups.map(g => <Row key={g.id}><td className="subj nowrap">{g.name}</td><td className="wide muted">{g.means}</td><td className="r num" data-l="Picks">{g.picks}</td><td className="r num" data-l="Bets">{g.bets}</td><td className="r num" data-l="Wins">{g.wins}</td><td className="r num" data-l="Typical change">{pct(g.change)}</td><td className="r num" data-l="Similar stocks">{pct(g.similar)}</td></Row>)}</tbody></Table>
      </Section>
      <Section title="Every pick" note="Changes between the set dates decide nothing. They are here so nothing is hidden.">
        <Table><thead><HeadRow><th>Stock</th><th>Group</th><th>What we said</th><th>Written</th><th className="r">Then</th><th className="r">Now</th><th className="r">Change</th><th className="r">Similar stocks</th><th className="r">Index</th><th>State</th></HeadRow></thead>
          <tbody>{[...s.picks].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || b.on.localeCompare(a.on)).map((p, n) => <Row key={n}><td className="subj">{p.idea ? <Link className="head-l" href={`${DESK}/ideas/${p.idea}`}>{p.name}</Link> : p.name} {p.ticker && <span className="tick">{p.ticker}</span>}</td><td className="nowrap">{names.get(p.group) ?? p.group}</td><td className="wide muted">{p.said}</td><td className="num nowrap">{fmtDate(p.on)}</td><td className="r num" data-l="Then">{price(p.from, p.currency)}</td><td className="r num" data-l="Now">{price(p.now, p.currency)}</td><td className="r num" data-l="Change">{pct(p.change)}</td><td className="r num" data-l="Similar stocks">{pct(p.similar)}</td><td className="r num" data-l="Index">{pct(p.index)}</td><td className="muted">{p.state}</td></Row>)}</tbody></Table>
      </Section>
      {s.odds && s.odds.length > 0 && <Section title="How much a score can tell" note="The chance of reaching the wins needed, for different amounts of skill. This is why the verdict waits.">
        <Table><thead><HeadRow><th>Finished bets</th><th className="r">Wins needed</th>{s.odds[0].chances.map(c => <th key={c.skill} className="r">{c.skill}</th>)}</HeadRow></thead><tbody>{s.odds.map(o => <Row key={o.bets}><td className="num">{o.bets}</td><td className="r num" data-l="Wins needed">{o.wins}</td>{o.chances.map(c => <td key={c.skill} className="r num" data-l={c.skill}>{c.pct}%</td>)}</Row>)}</tbody></Table>
      </Section>}
    </div>
  );
}
