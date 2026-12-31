import type { Metadata } from 'next';
import Link from 'next/link';
import { Top } from '@/components/explore/Library';
import { Grid, Section } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { Stat } from '@/components/ui';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

export const metadata: Metadata = { title: 'Track record' };
const pct = (v?: number) => (v === undefined ? <span className="none">–</span> : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`), price = (v: number, currency: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: v >= 1000 ? 0 : 2 }).format(v);

/** The one in the middle, which a single wild stock cannot pull along. */
const middle = (all: (number | undefined)[]) => { const v = all.filter(x => x !== undefined).sort((a, b) => a - b), n = v.length; return n ? (v[(n - 1) >> 1] + v[n >> 1]) / 2 : undefined; };

export default async function Track() {
  const m = await desk('/track-record'), s = m.d.score;
  if (!s) return <div className="page"><Top m={m} at="track-record" title="Track record">No picks have been scored yet.</Top></div>;
  // an idea is an idea here, whatever we thought of its checks on the first day. One we turned down is no pick of ours, so it is scored apart
  const picks = s.picks.filter(p => p.group !== 'rejected'), kind = (g: string) => (g === 'candidate' || g === 'watch' ? 'idea' : g), order = [...new Set(s.groups.map(g => kind(g.id)))].filter(g => picks.some(p => kind(p.group) === g));
  const kinds = order.map(id => { const all = s.groups.filter(g => kind(g.id) === id), its = picks.filter(p => kind(p.group) === id); return { id, name: id === 'idea' ? 'Ideas' : all[0].name, means: id === 'idea' ? 'The stock behind each of our ideas.' : all[0].means, picks: its.length, wins: all.reduce((n, g) => n + g.wins, 0), change: middle(its.map(p => p.change)), similar: middle(its.map(p => p.similar)) }; });
  const names = new Map(kinds.map(k => [k.id, k.name]));
  return (
    <div className="page">
      <Top m={m} at="track-record" title="Track record" crumb={`Prices to ${fmtDate(s.prices_to)}`}>{s.rule}</Top>
      <Grid cols="stats"><Stat v={s.verdict} l="verdict so far" /><Stat v={`${s.finished} of ${s.needed}`} l="finished bets needed for a first verdict" /><Stat v={s.wins} l="wins so far" />{s.next && <Stat v={fmtDate(s.next.on)} l={s.next.what} />}</Grid>
      <Section title="By kind of pick" note="One bet is one theme in one quarter, so five picks on one theme count once. “Similar stocks” moved about as much and were about as large when the pick was written.">
        <Table><thead><HeadRow><th>Kind</th><th>What it means</th><th className="r">Picks</th><th className="r">Wins</th><th className="r">Typical change</th><th className="r">Similar stocks</th></HeadRow></thead>
          <tbody>{kinds.map(g => <Row key={g.id}><td className="subj nowrap">{g.name}</td><td className="wide muted">{g.means}</td><td className="r num" data-l="Picks">{g.picks}</td><td className="r num" data-l="Wins">{g.wins}</td><td className="r num" data-l="Typical change">{pct(g.change)}</td><td className="r num" data-l="Similar stocks">{pct(g.similar)}</td></Row>)}</tbody></Table>
      </Section>
      <Section title="Every pick" note="Changes between the set dates decide nothing yet. Ideas we turned down are scored apart, to see whether our checks help.">
        <Table><thead><HeadRow><th>Stock</th><th>Kind</th><th>What we said</th><th>Written</th><th className="r">Then</th><th className="r">Now</th><th className="r">Change</th><th className="r">Similar stocks</th><th className="r">Index</th><th>State</th></HeadRow></thead>
          <tbody>{[...picks].sort((a, b) => order.indexOf(kind(a.group)) - order.indexOf(kind(b.group)) || b.on.localeCompare(a.on)).map((p, n) => <Row key={n}><td className="subj">{p.idea ? <Link className="head-l" href={`${DESK}/ideas/${p.idea}`}>{p.name}</Link> : p.name} {p.ticker && <span className="tick">{p.ticker}</span>}</td><td className="nowrap">{names.get(kind(p.group))}</td><td className="wide muted">{p.said}</td><td className="num nowrap">{fmtDate(p.on)}</td><td className="r num" data-l="Then">{price(p.from, p.currency)}</td><td className="r num" data-l="Now">{price(p.now, p.currency)}</td><td className="r num" data-l="Change">{pct(p.change)}</td><td className="r num" data-l="Similar stocks">{pct(p.similar)}</td><td className="r num" data-l="Index">{pct(p.index)}</td><td className="muted">{p.state}</td></Row>)}</tbody></Table>
      </Section>
      {s.odds && s.odds.length > 0 && <Section title="How much a score can tell" note="The chance of reaching the wins needed, for different amounts of skill. This is why the verdict waits.">
        <Table><thead><HeadRow><th>Finished bets</th><th className="r">Wins needed</th>{s.odds[0].chances.map(c => <th key={c.skill} className="r">{c.skill}</th>)}</HeadRow></thead><tbody>{s.odds.map(o => <Row key={o.bets}><td className="num">{o.bets}</td><td className="r num" data-l="Wins needed">{o.wins}</td>{o.chances.map(c => <td key={c.skill} className="r num" data-l={c.skill}>{c.pct}%</td>)}</Row>)}</tbody></Table>
      </Section>}
    </div>
  );
}
