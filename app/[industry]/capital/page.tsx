import type { Metadata } from 'next';
import Link from 'next/link';
import { Helpers, SrcCell } from '@/components/blocks';
import { Fold } from '@/components/controls';
import type { CapitalView } from '@/components/graph/views';
import { InvestorLookup, type Look } from '@/components/InvestorLookup';
import { DealTable, MetricTable } from '@/components/tables';
import { Ent, Stat } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate, money } from '@/lib/format';
import { backers, backersOf, dealName, deals, investors, isLoan, period, roundName, trails, unnamed, type Backer } from '@/lib/invest';
import { newsAbout, storyKey } from '@/lib/news';
import { load, type PageProps } from '@/lib/page';
import { dealRows, metricRows } from '@/lib/rows';
import type { GEdge } from '@/lib/types';
import { Grid, Head, Section, Many } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';

export const metadata: Metadata = { title: 'Investors and deals' };
const GROUPS: Backer['group'][] = ['Funds', 'Strategic', 'Lenders', 'Individuals', 'Government'];

export default async function Capital({ params }: PageProps) {
  const { m, base } = await load(params);
  const ds = deals(m), bs = backers(m);
  const priv = bs.filter(b => b.group !== 'Government');
  const total = (list: typeof ds) => list.reduce((s, d) => s + (d.amount ?? 0), 0);
  const equity = ds.filter(d => d.entity && d.amount && m.get(d.entity).financing_details!.instrument_type === 'equity_round');
  const other = ds.filter(d => d.entity && d.amount && !equity.includes(d)), awards = ds.filter(d => !d.entity && d.amount);
  const individuals = new Set([...priv.filter(b => b.group === 'Individuals').map(b => b.id), ...priv.flatMap(b => b.positions.flatMap(p => p.people.map(x => x.id)))]);

  /* one picture per company, and one of the investors that are in several */
  const behind = (co: string) => backersOf(m, co).filter(x => x.group !== 'Government' && x.id !== co);
  const cos = [...new Set(priv.flatMap(b => b.positions.map(p => p.company)))].sort((a, b) => behind(b).length - behind(a).length);
  const multi = priv.filter(b => b.positions.length > 1);
  const views: CapitalView[] = [
    { id: '@multi', name: 'Investors in more than one company', columns: [
      { id: 'p', title: 'People', ids: [...new Set(multi.flatMap(b => b.positions.flatMap(p => p.people.map(x => x.id))))].filter(id => !multi.some(b => b.id === id)) },
      { id: 'b', title: 'Investors', ids: multi.map(b => b.id) }, { id: 'c', title: 'Companies', ids: [...new Set(multi.flatMap(b => b.positions.map(p => p.company)))].filter(id => !multi.some(b => b.id === id)) }] },
    ...cos.map(co => {
      const list = behind(co);
      const rounds = ds.filter(d => d.entity && d.recipient === co).map(d => d.entity!).reverse();
      return { id: co, name: m.get(co).name, n: list.length, columns: [
        { id: 'p', title: 'People', ids: [...new Set(list.flatMap(x => x.p.people.map(y => y.id)))].filter(id => !list.some(x => x.id === id)) },
        { id: 'b', title: 'Investors', ids: list.map(x => x.id) }, { id: 'r', title: 'Rounds', ids: rounds }, { id: 'c', title: 'Company', ids: [co] }] };
    }),
  ];
  /* and one per investor, whoever they are */
  const uniq = (ids: (string | null)[]) => [...new Set(ids)].filter((x): x is string => !!x), name = (id: string) => ({ id, name: m.get(id).name });
  const looks: Look[] = investors(m).map(x => {
    const cs = uniq(x.stakes.map(s => s.company)), firms = uniq(x.stakes.map(s => s.via)), rounds = uniq(x.stakes.flatMap(s => s.rounds.map(r => r.id))), person = x.group === 'Individuals';
    const news = [...new Map([x.id, ...cs].flatMap(id => newsAbout(m, id)).map(n => [n.url, n])).values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
    return { ...name(x.id), group: x.group, what: m.get(x.id).description, n: cs.length,
      stakes: x.stakes.map(s => ({ ...ent(m, s.company), via: s.via ? name(s.via) : null, rounds: s.rounds.map(r => ({ id: r.id, name: roundName(m, r.id), lead: r.lead })), people: s.people.map(name) })),
      staff: x.staff.map(name), mates: x.mates.slice(0, 12).map(y => ({ ...name(y.id), n: y.n })), more: Math.max(0, x.mates.length - 12), news: news.map(n => ({ key: storyKey(n), date: fmtDate(n.date), title: n.point ?? n.title })),
      columns: [person ? { id: 'b', title: 'Person', ids: [x.id] } : { id: 'p', title: 'People', ids: uniq(x.stakes.flatMap(s => s.people)) }, person ? { id: 'f', title: 'Firms', ids: firms } : { id: 'b', title: 'Investor', ids: [x.id] }, { id: 'r', title: 'Rounds', ids: rounds }, { id: 'c', title: 'Companies', ids: cs.filter(c => c !== x.id) }].filter(c => c.ids.length) };
  });
  const shown = m.subgraph(new Set([...views, ...looks].flatMap(v => v.columns.flatMap(c => c.ids))));
  const works = new Set(priv.flatMap(b => b.positions.flatMap(p => p.people.map(x => `${x.id}>${b.id}`))));
  const own = new Set(priv.filter(b => b.group === 'Individuals').map(b => b.id));
  // a line straight to the company says nothing once the investor's round is drawn
  const viaRound = new Set(priv.flatMap(b => b.positions.filter(p => p.rounds.length).map(p => `${b.id}>${p.company}`)));
  const edges: GEdge[] = shown.edges.filter(e => (e.type === 'WORKS_AT' ? works.has(`${e.from}>${e.to}`) : e.cat === 'funding' && !viaRound.has(`${e.from}>${e.to}`) && (m.get(e.from).entity_type !== 'person' || own.has(e.from))));
  // the overview skips the rounds, so it links an investor straight to the company
  const direct = new Set(edges.map(e => `${e.from}>${e.to}`));
  multi.forEach(b => b.positions.filter(p => !direct.has(`${b.id}>${p.company}`)).forEach(p => edges.push({ id: `s:${b.id}:${p.company}`, from: b.id, to: p.company, type: 'INVESTS_IN', cat: m.catOf('INVESTS_IN'), conf: 'high', mod: 'confirmed', fwd: false, hub: true, note: p.rounds.map(r => roundName(m, r.id)).join(', ') || null })));

  // partners named in a round their firm is not named in: the step between is drawn, as not confirmed
  const drawn = new Set(edges.map(e => `${e.from}>${e.to}`));
  priv.forEach(b => b.positions.forEach(p => p.rounds.filter(r => !drawn.has(`${b.id}>${r.id}`)).forEach(r => edges.push({ id: `via:${b.id}:${r.id}`, from: b.id, to: r.id, type: 'PARTICIPATES_IN_FINANCING', cat: m.catOf('PARTICIPATES_IN_FINANCING'), conf: 'low', mod: 'potential', fwd: true, hub: true, note: 'Its people are named in this round; the firm itself is not' }))));

  const usd = m.E.filter(e => e.entity_type !== 'financing_round').flatMap(e => metricRows(m, e)).filter(r => r.unit === 'USD');
  const holes = unnamed(m), grants = awards.filter(d => !isLoan(d)), loans = awards.filter(isLoan);
  const when = (list: typeof ds) => {
    const p = period(list, m.asOf);
    if (!p.first) return 'No dates on file';
    return <>{p.first === p.last ? p.first : `${p.first} to ${p.last}`}{p.undated > 0 && `, plus ${p.undated} with no date`}<br />{p.year === total(list) ? 'All' : p.year ? money(p.year) : 'None'} in the last 12 months</>;
  };
  return (
    <div className="page">
      <Head title="Investors and deals">Who has put money in, through which round, and the individual behind each firm&apos;s decision where a source names one. Totals count every deal on file with a stated amount, as of {fmtDate(m.asOf)}.</Head>
      <Grid cols="stats">
        <Stat v={money(total(equity))} l={`raised in ${equity.length} private rounds`} when={when(equity)} /><Stat v={money(total(other))} l={`from ${other.length} share offerings and loans`} when={when(other)} />
        <Stat v={money(total(grants))} l={`in ${grants.length} government grants and contracts`} when={when(grants)} /><Stat v={money(total(loans))} l={`in ${loans.length} government loans and guarantees`} when={when(loans)} />
        <Stat v={priv.length - own.size} l="firms and companies that invested or lent" when="All years on file" /><Stat v={individuals.size} l={`named individuals, ${own.size} of them with their own money`} when="All years on file" />
      </Grid>
      <Section title="Follow the money" note="Start from a company to see who backed it, or from an investor to see everything they are in. Hover a name to follow its deals end to end. A person lights up with a round only if a source ties them to it, or if no source says which round.">
        <InvestorLookup nodes={shown.nodes} edges={edges} trails={trails(m)} views={views} looks={looks} start={cos.find(c => m.focusCore.has(c)) ?? ''} />
      </Section>
      <Section title="Who did each deal" note={`One line for each person on each round. “Own money” marks an individual investing for themselves. ${holes.deals.length} investor and round pairs have nobody named in any source found so far.`}>
        <DealTable rows={dealRows(m)} />
      </Section>
      <Section title="Rounds and awards">
        <Fold total={ds.length}><Table><thead><HeadRow><th>Date</th><th>Recipient</th><th>Type</th><th className="r">Amount</th><th className="r">Valuation</th><th>Led by</th><th className="r">Investors</th><th>Detail</th><th>Sources</th></HeadRow></thead>
          <tbody>{ds.map(d => { const lead = d.from.filter(x => x.lead); return <Row key={d.id}><td className="num nowrap">{fmtDate(d.date, d.precision) || <span className="none">–</span>}</td><td><Ent {...ent(m, d.recipient)} /></td>
            <td className="nowrap">{d.entity ? <Link className="link" href={`${base}/entities/${d.entity}`}>{dealName(m, d)}</Link> : dealName(m, d)}</td><td className="r num">{d.amount ? money(d.amount) : <span className="none">–</span>}</td><td className="r num" data-l="Valuation">{d.valuation ? money(d.valuation) : <span className="none">–</span>}</td>
            <td><Many>{lead.map(x => <span key={x.id}><Ent {...ent(m, x.id)} />{x.people.length > 0 && <span className="xs muted"> {x.people.map(p => m.get(p.id).name).join(', ')}</span>}</span>)}{!lead.length && <span className="none">–</span>}</Many></td>
            <td className="r num" data-l="Investors">{d.entity ? d.from.length || <span className="none">–</span> : <span className="none">–</span>}</td><td className="muted wide">{d.note}</td><td><SrcCell m={m} ids={d.sources} max={2} /></td></Row>; })}</tbody></Table></Fold>
      </Section>
      <Section title="Every backer" note="Largest number of companies first. Open a name to see who else has money in the same companies.">
        <Fold total={bs.length}><Table look="set"><colgroup><col style={{ width: '22%' }} /><col style={{ width: '24%' }} /><col style={{ width: '30%' }} /><col /></colgroup><thead><HeadRow><th>Backer</th><th>In</th><th>People on it</th><th>Also at the firm</th></HeadRow></thead>
          {GROUPS.filter(k => bs.some(b => b.group === k)).map(k => (
            <tbody key={k}><tr><th colSpan={5} scope="colgroup">{k} ({bs.filter(b => b.group === k).length})</th></tr>
              {bs.filter(b => b.group === k).flatMap(b => b.positions.map((x, i) => { const rest = b.people.filter(p => !b.positions.some(q => q.people.some(h => h.id === p.id))); return <Row key={b.id + x.company} className={i ? 'cont' : undefined}><td>{i === 0 && <Ent {...ent(m, b.id)} />}</td>
                <td><Ent {...ent(m, x.company, true)} />{x.rounds.length > 0 && <div className="xs muted">{x.rounds.map((r, j) => <span key={r.id}>{j > 0 && ', '}<Link className="nowrap" prefetch={false} href={`${base}/entities/${r.id}`}>{roundName(m, r.id)}</Link>{r.lead ? ' (lead)' : ''}</span>)}</div>}</td>
                <td className="wide">{k === 'Individuals' ? <span className="muted">Own money</span> : k === 'Government' ? <span className="none">–</span> : <Helpers m={m} list={x.people} />}</td>
                <td>{i === 0 && rest.length > 0 && <Many>{rest.map(p => <div key={p.id}><Ent {...ent(m, p.id)} />{p.title && <div className="xs muted">{p.title}{!p.now && ', no longer there'}</div>}</div>)}</Many>}</td></Row>; }))}</tbody>))}
        </Table></Fold>
      </Section>
      <Section title="Other dollar figures" note="Revenue, backlog, contracts and project costs as reported. These are different kinds of money, so they are not added up."><MetricTable rows={usd} controls={false} /></Section>
    </div>
  );
}
