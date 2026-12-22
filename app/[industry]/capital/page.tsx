import type { Metadata } from 'next';
import Link from 'next/link';
import { Head, Helpers, Section, SrcCell } from '@/components/blocks';
import { Fold } from '@/components/Fold';
import { CapitalFlow, type CapitalView } from '@/components/graph/views';
import { DealTable, MetricTable } from '@/components/tables';
import { Ent, Stat } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate, money } from '@/lib/format';
import { backers, backersOf, dealName, deals, roundName, unnamed, type Backer } from '@/lib/invest';
import { load, type PageProps } from '@/lib/page';
import { dealRows, metricRows } from '@/lib/rows';
import type { GEdge } from '@/lib/types';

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
  const cos = [...new Set(priv.flatMap(b => b.positions.map(p => p.company)))].sort((a, b) => backersOf(m, b).length - backersOf(m, a).length);
  const multi = priv.filter(b => b.positions.length > 1);
  const views: CapitalView[] = [
    { id: '@multi', name: 'Investors in more than one company', columns: [
      { id: 'p', title: 'People', ids: [...new Set(multi.flatMap(b => b.positions.flatMap(p => p.people.map(x => x.id))))].filter(id => !multi.some(b => b.id === id)) },
      { id: 'b', title: 'Investors', ids: multi.map(b => b.id) }, { id: 'c', title: 'Companies', ids: [...new Set(multi.flatMap(b => b.positions.map(p => p.company)))].filter(id => !multi.some(b => b.id === id)) }] },
    ...cos.map(co => {
      const list = backersOf(m, co).filter(x => x.group !== 'Government' && x.id !== co);
      const rounds = ds.filter(d => d.entity && d.recipient === co).map(d => d.entity!).reverse();
      return { id: co, name: m.get(co).name, columns: [
        { id: 'p', title: 'People', ids: [...new Set(list.flatMap(x => x.p.people.map(y => y.id)))].filter(id => !list.some(x => x.id === id)) },
        { id: 'b', title: 'Investors', ids: list.map(x => x.id) }, { id: 'r', title: 'Rounds', ids: rounds }, { id: 'c', title: 'Company', ids: [co] }] };
    }),
  ];
  const shown = m.subgraph(views.flatMap(v => v.columns.flatMap(c => c.ids)));
  const works = new Set(priv.flatMap(b => b.positions.flatMap(p => p.people.map(x => `${x.id}>${b.id}`))));
  const own = new Set(priv.filter(b => b.group === 'Individuals').map(b => b.id));
  // a line straight to the company says nothing once the investor's round is drawn
  const viaRound = new Set(priv.flatMap(b => b.positions.filter(p => p.rounds.length).map(p => `${b.id}>${p.company}`)));
  const edges: GEdge[] = shown.edges.filter(e => (e.type === 'WORKS_AT' ? works.has(`${e.from}>${e.to}`) : e.cat === 'funding' && !viaRound.has(`${e.from}>${e.to}`) && (m.get(e.from).entity_type !== 'person' || own.has(e.from))));
  // the overview skips the rounds, so it links an investor straight to the company
  const direct = new Set(edges.map(e => `${e.from}>${e.to}`));
  multi.forEach(b => b.positions.filter(p => !direct.has(`${b.id}>${p.company}`)).forEach(p => edges.push({ id: `s:${b.id}:${p.company}`, from: b.id, to: p.company, type: 'INVESTS_IN', cat: m.catOf('INVESTS_IN'), conf: 'high', mod: 'confirmed', fwd: false, hub: true, note: p.rounds.map(r => roundName(m, r.id)).join(', ') || null })));

  const usd = m.E.filter(e => e.entity_type !== 'financing_round').flatMap(e => metricRows(m, e)).filter(r => r.unit === 'USD');
  const holes = unnamed(m);
  return (
    <div className="page">
      <Head title="Investors and deals">Who has put money in, through which round, and the individual behind each firm&apos;s decision where a source names one.</Head>
      <div className="cells stats">
        <Stat v={money(total(equity))} l={`raised in ${equity.length} private rounds with a stated amount`} /><Stat v={money(total(other))} l={`from share offerings and loans (${other.length})`} /><Stat v={money(total(awards))} l={`in government awards with a stated amount (${awards.length})`} />
        <Stat v={priv.length - own.size} l="firms and companies that invested or lent" /><Stat v={individuals.size} l={`named individuals, ${own.size} of them with their own money`} />
      </div>
      <Section title="Where the money came from" note="Pick a company to see the people, the firms they acted for and the rounds they joined. Hover to trace one investor.">
        <CapitalFlow nodes={shown.nodes} edges={edges} views={views} start={cos.find(c => m.focusCore.has(c)) ?? ''} />
      </Section>
      <Section title="Who did each deal" note={`One line for each person on each round. “Own money” marks an individual investing for themselves. ${holes.deals.length} investor and round pairs have nobody named in any source found so far.`}>
        <DealTable rows={dealRows(m)} />
      </Section>
      <Section title="Rounds and awards">
        <Fold total={ds.length}><div className="tw cards"><table><thead><tr><th>Date</th><th>Recipient</th><th>Type</th><th className="r">Amount</th><th className="r">Valuation</th><th>Led by</th><th className="r">Investors</th><th>Detail</th><th>Sources</th></tr></thead>
          <tbody>{ds.map(d => { const lead = d.from.filter(x => x.lead); return <tr key={d.id}><td className="num nowrap">{fmtDate(d.date, d.precision) || <span className="none">Undated</span>}</td><td><Ent {...ent(m, d.recipient)} /></td>
            <td className="nowrap">{d.entity ? <Link className="link" href={`${base}/entities/${d.entity}`}>{dealName(m, d)}</Link> : dealName(m, d)}</td><td className="r num">{d.amount ? money(d.amount) : <span className="none">Not stated</span>}</td><td className="r num" data-l="Valuation">{d.valuation ? money(d.valuation) : <span className="none">–</span>}</td>
            <td><div className="stack">{lead.map(x => <span key={x.id}><Ent {...ent(m, x.id)} />{x.people.length > 0 && <span className="xs muted"> {x.people.map(p => m.get(p.id).name).join(', ')}</span>}</span>)}{!lead.length && <span className="none">Not stated</span>}</div></td>
            <td className="r num" data-l="Investors">{d.entity ? d.from.length || <span className="none">–</span> : <span className="none">–</span>}</td><td className="muted" style={{ minWidth: 205 }}>{d.note}</td><td><SrcCell m={m} ids={d.sources} max={2} /></td></tr>; })}</tbody></table></div></Fold>
      </Section>
      <Section title="Every backer" note="Largest number of companies first. Open a name to see who else has money in the same companies.">
        <Fold total={bs.length}><div className="tw cards"><table className="set"><colgroup><col style={{ width: '22%' }} /><col style={{ width: '24%' }} /><col style={{ width: '30%' }} /><col /></colgroup><thead><tr><th>Backer</th><th>In</th><th>People on it</th><th>Also at the firm</th></tr></thead>
          {GROUPS.filter(k => bs.some(b => b.group === k)).map(k => (
            <tbody key={k}><tr><th colSpan={4} scope="colgroup">{k} ({bs.filter(b => b.group === k).length})</th></tr>
              {bs.filter(b => b.group === k).flatMap(b => b.positions.map((x, i) => { const rest = b.people.filter(p => !b.positions.some(q => q.people.some(h => h.id === p.id))); return <tr key={b.id + x.company} className={i ? 'cont' : undefined}><td>{i === 0 && <Ent {...ent(m, b.id)} />}</td>
                <td><Ent {...ent(m, x.company, true)} />{x.rounds.length > 0 && <div className="xs muted">{x.rounds.map((r, j) => <span key={r.id}>{j > 0 && ', '}<Link className="nowrap" prefetch={false} href={`${base}/entities/${r.id}`}>{roundName(m, r.id)}</Link>{r.lead ? ' (lead)' : ''}</span>)}</div>}</td>
                <td className="wide">{k === 'Individuals' ? <span className="muted">Own money</span> : k === 'Government' ? <span className="none">–</span> : <Helpers m={m} list={x.people} />}</td>
                <td>{i === 0 && rest.length > 0 && <div className="stack">{rest.map(p => <div key={p.id}><Ent {...ent(m, p.id)} />{p.title && <div className="xs muted">{p.title}{!p.now && ', no longer there'}</div>}</div>)}</div>}</td></tr>; }))}</tbody>))}
        </table></div></Fold>
      </Section>
      <Section title="Other dollar figures" note="Revenue, backlog, contracts and project costs as reported. These are different kinds of money, so they are not added up."><MetricTable rows={usd} controls={false} /></Section>
    </div>
  );
}
