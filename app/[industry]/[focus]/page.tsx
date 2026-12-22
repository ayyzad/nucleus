import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CapacityChart, DealList, EventList, GapList, Head, Helpers, Particle, Section } from '@/components/blocks';
import { FlowColumns } from '@/components/graph/views';
import { NetworkExplorer } from '@/components/graph/NetworkExplorer';
import { Badge, Ent } from '@/components/ui';
import { ent } from '@/lib/ent';
import { capacityBars, pairings, type Party } from '@/lib/focus';
import { human } from '@/lib/format';
import { backers, deals, listedWaysIn, peopleRows, roundName } from '@/lib/invest';
import { load, onFirstVisit, type PageProps } from '@/lib/page';

export const generateStaticParams = onFirstVisit;
export async function generateMetadata({ params }: PageProps<{ focus: string }>): Promise<Metadata> {
  const { ind } = await load(params);
  return { title: ind.focus?.headline };
}

export default async function FocusPage({ params }: PageProps<{ focus: string }>) {
  const { m, ind, base, p } = await load(params);
  const f = ind.focus;
  if (!f || f.slug !== p.focus) notFound();
  const caps = capacityBars(m, f);
  const main = caps[0];
  const rows = pairings(m, f);
  const L = f.pairing.labels;

  /* who fuels whom, as columns: inputs, makers, users, buyers */
  const col = (k: 'inputs' | 'makers' | 'buyers') => [...new Set(rows.flatMap(r => r[k].map(x => x.id)))];
  const users = rows.filter(r => r.makers.length + r.inputs.length + r.buyers.length).map(r => r.id);
  const makers = col('makers').filter(id => !users.includes(id));
  const inputs = col('inputs').filter(id => !makers.includes(id) && !users.includes(id));
  const buyers = col('buyers').filter(id => ![...users, ...makers, ...inputs].includes(id));
  const columns = [{ id: 'in', title: L.input, ids: inputs }, { id: 'mk', title: L.maker, ids: makers }, { id: 'us', title: L.user, ids: users }, { id: 'by', title: L.buyer, ids: buyers }];
  const shown = new Set(columns.flatMap(c => c.ids));
  const flow = m.subgraph(shown);
  // links that run through a plant, design or subsidiary are drawn between the companies
  const has = new Set(flow.edges.map(e => [e.from, e.to].sort().join('|')));
  rows.forEach(r => ([['makers', 'SUPPLIES_FUEL', 1], ['inputs', 'SUPPLIES_ENRICHMENT', 1], ['buyers', 'SUPPLIES_REACTORS_TO', 0]] as const).forEach(([k, type, inward]) => r[k].forEach(x => {
    const key = [x.id, r.id].sort().join('|');
    if (x.id === r.id || has.has(key) || !shown.has(x.id) || !shown.has(r.id)) return;
    has.add(key);
    flow.edges.push({ id: `p:${k}:${r.id}:${x.id}`, from: inward ? x.id : r.id, to: inward ? r.id : x.id, type, cat: m.catOf(type), conf: 'high', mod: x.fwd ? 'planned' : 'confirmed', fwd: x.fwd, hub: false, note: x.note || null });
  })));
  const supplyOnly = flow.edges.filter(e => ['supply', 'demand', 'ownership'].includes(e.cat));

  const core = m.focusCore;
  const upcoming = m.upcoming.filter(e => core.has(e.entity)), late = m.events.filter(e => e.phase === 'overdue' && core.has(e.entity)), past = m.past.filter(e => core.has(e.entity));
  const money = deals(m).filter(d => core.has(d.recipient) || (d.entity && core.has(d.entity)));
  const inCore = (b: ReturnType<typeof backers>[number]) => b.positions.filter(x => core.has(x.company));
  const funders = backers(m).filter(b => b.group !== 'Government' && inCore(b).length).sort((a, b) => inCore(b).length - inCore(a).length || inCore(b).reduce((s, x) => s + x.rounds.length, 0) - inCore(a).reduce((s, x) => s + x.rounds.length, 0));
  const people = peopleRows(m).filter(x => x.posts.some(q => q.now && core.has(q.org)) || x.own.some(i => core.has(i)) || x.deals.some(d => core.has(d.company)));
  const players = m.nodes.filter(n => core.has(n.id) && (n.type === 'company' || n.type === 'institution')).sort((a, b) => +!!b.ticker - +!!a.ticker || b.deg - a.deg);
  const gaps = m.kb.open_gaps.filter(g => g.subject_ids.some(id => core.has(id)));
  const runs = people.filter(x => x.runs && x.posts.some(q => q.now && !q.board && core.has(q.org) && m.get(q.org).entity_type !== 'investor')), repeat = funders.filter(b => inCore(b).length > 1);
  // the network keeps lead and repeat investors and the people they sent; the full list is on the investors page
  const main$ = new Set([...money.flatMap(d => d.from.filter(x => x.lead).map(x => x.id)), ...repeat.map(b => b.id)]);
  const deciders = people.filter(x => x.runs || x.posts.some(q => q.board && q.now && core.has(q.org)));
  const around = m.subgraph([...core, ...f.enablers, ...main$, ...money.flatMap(d => (d.entity ? [d.entity] : [])), ...deciders.map(x => x.id)]);
  const parties = (list: Party[]) => (list.length
    ? <div className="stack">{list.map(x => <span key={x.id}><Ent {...ent(m, x.id, true)} focus={false} fwd={x.fwd} />{x.note && <div className="xs muted">{x.note}</div>}</span>)}</div>
    : <span className="none">None sourced</span>);

  return (
    <div className="page">
      <section className="cells hero">
        <div className="cell lead">
          <div><h1>{f.headline}</h1><p className="muted" style={{ marginTop: 10, maxWidth: '46ch' }}>{f.description}</p></div>
          {main && <><div className="duel">
            <span className="v num hot">{main.running}</span><span className="v num">{main.announced}</span><span />
            <span className="l">{main.unit} of capacity running</span><span className="l">{main.unit} announced</span>
          </div>
          <p className="muted small" style={{ maxWidth: '60ch' }}>{main.running > 0 && main.announced > main.running ? <>Announced capacity is {Math.round(main.announced / main.running)} times what runs today, across</> : 'Across'} the {main.bars.length} {main.bars.length === 1 ? 'plant' : 'plants'} that report in {main.unit}.</p></>}
        </div>
        {f.layers && <div className="cell" style={{ display: 'grid', alignItems: 'center' }}><Particle layers={f.layers} /></div>}
      </section>

      <Section title={f.pairing.title} note="Every sourced supplier and buyer for each developer. Dashed links and lighter names are planned, not yet confirmed.">
        <FlowColumns nodes={flow.nodes} edges={supplyOnly} columns={columns} gap={130} height={390} />
        <div className="tw" style={{ marginTop: 12 }}><table className="dense">
          <thead><tr><th>{L.user}</th><th className="r">Output</th><th>Status</th><th>{L.maker}</th><th>{L.input}</th><th>{L.allocation}</th><th>{L.buyer}</th><th>Listed ways in</th></tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.id}>
              <td><Ent {...ent(m, r.id)} focus={false} />{r.designs.length > 0 && <div className="xs muted">{r.designs.map(d => m.get(d).name).join(', ')}</div>}</td>
              <td className="r num nowrap">{r.output ?? <span className="none">–</span>}</td><td className="nowrap"><Badge v={r.status} /></td>
              <td>{parties(r.makers)}</td><td>{parties(r.inputs)}</td>
              <td>{r.allocations.length ? r.allocations.map(a => <div key={a} className="nowrap">{a}</div>) : <span className="none">None sourced</span>}</td>
              <td>{parties(r.buyers)}</td>
              <td>{r.listed.length ? <span className="tags" style={{ gap: '2px 8px' }}>{r.listed.map(id => <Link key={id} prefetch={false} className="tick" href={`${base}/entities/${id}`} title={m.get(id).name}>{m.nodeById.get(id)!.ticker}</Link>)}</span> : <span className="none">None on file</span>}</td>
            </tr>))}</tbody>
        </table></div>
      </Section>

      {caps.length > 0 && <section className={`cells ${caps.length > 1 ? 'c2' : ''}`}>{caps.map(c => <div className="cell" key={c.id}><CapacityChart m={m} c={c} /></div>)}</section>}

      <section className="cells c2">
        <div className="cell flush"><div className="cell-h"><h2>Coming up</h2><span className="muted small">{upcoming.length} dates</span></div><EventList m={m} rows={[...late, ...upcoming]} limit={7} /><Link className="more" href={`${base}/events?scope=@focus`}>All {f.name} events</Link></div>
        <div className="cell flush"><div className="cell-h"><h2>Latest developments</h2><span className="muted small">{past.length} so far</span></div><EventList m={m} rows={past} limit={7} /><Link className="more" href={`${base}/events?scope=@focus&phase=past`}>All that has happened</Link></div>
      </section>

      {repeat.length > 0 && <Section title={`Who is betting on more than one ${f.name} company`} note={`${funders.length} private backers have money in the ${f.name} chain. These ${repeat.length} are in at least two of its companies, with the person a source ties to each one.`}>
        <div className="tw cards"><table><thead><tr><th>Investor</th><th>Company</th><th>Rounds</th><th>People on it</th></tr></thead>
          <tbody>{repeat.flatMap(b => inCore(b).map((x, i) => <tr key={b.id + x.company} className={i ? 'cont' : undefined}><td>{i === 0 && <Ent {...ent(m, b.id)} focus={false} />}</td><td><Ent {...ent(m, x.company)} focus={false} /></td>
            <td>{x.rounds.length ? x.rounds.map((q, k) => <span key={q.id}>{k > 0 && ', '}<Link className="link nowrap" prefetch={false} href={`${base}/entities/${q.id}`}>{roundName(m, q.id)}</Link>{q.lead && ' (lead)'}</span>) : <span className="none">{m.get(x.company).entity_type === 'company' ? 'Round not named' : 'Backs the project'}</span>}</td>
            <td className="wide">{b.group === 'Individuals' ? <span className="muted">Own money</span> : <Helpers m={m} list={x.people} />}</td></tr>))}</tbody></table></div>
        <p style={{ marginTop: 10 }}><Link className="link" href={`${base}/capital?scope=@focus`}>Every {f.name} investor, round and person</Link></p>
      </Section>}

      <Section title={`The ${f.name} network`} note="Makers, reactors, plants, lead and repeat investors, founders, board members and the government programs they depend on. Click anyone to see their links; double-click to open their profile.">
        <NetworkExplorer nodes={around.nodes} edges={around.edges} view="force" height={680} />
      </Section>

      <Section title="Who is in it, and how to get exposure" note="Listed first. For companies with no ticker on file, the last column lists the public companies that own, fund, supply or partner with them.">
        <div className="tw"><table>
          <thead><tr><th>Company</th><th>Country</th><th>What it does</th><th>Status</th><th className="r">Links</th><th>Listed ways in</th></tr></thead>
          <tbody>{players.map(n => { const ways = n.ticker ? [] : listedWaysIn(m, n.id).slice(0, 5); return (
            <tr key={n.id}><td><Ent {...ent(m, n.id)} focus={false} /></td><td>{n.cc ?? <span className="none">–</span>}</td><td className="wide muted">{n.desc ?? n.roles.map(human).join(', ')}</td><td className="nowrap"><Badge v={n.op} /></td><td className="r num">{n.deg}</td>
              <td>{n.ticker ? <span className="tick">{n.ticker}{m.get(n.id).listing?.exchange ? `, ${m.get(n.id).listing!.exchange}` : ''}</span> : ways.length ? <div className="stack">{ways.map(w => <span key={w.id} className="nowrap"><Link prefetch={false} className="tick" href={`${base}/entities/${w.id}`} title={m.get(w.id).name}>{m.nodeById.get(w.id)!.ticker}</Link> <span className="xs muted">{w.how.toLowerCase()}{w.pct ? ` ${Math.round(w.pct)}%` : ''}</span></span>)}</div> : <span className="none">{m.get(n.id).status.ownership_status === 'unknown' ? 'Own listing not recorded' : 'None on file'}</span>}</td></tr>); })}</tbody>
        </table></div>
      </Section>

      <section className="cells c3">
        <div className="cell flush"><div className="cell-h"><h2>Who runs it</h2></div><ul className="rows">{runs.slice(0, 12).map(x => <li key={x.id}><Ent {...ent(m, x.id)} focus={false} /><span className="xs muted">{x.posts.filter(q => q.now && !q.board).map(q => [q.title, m.nodeById.get(q.org)!.short].filter(Boolean).join(', ')).join('; ')}</span></li>)}</ul><Link className="more" href={`${base}/people?scope=@focus`}>All {people.length} people around {f.name}</Link></div>
        <div className="cell flush"><div className="cell-h"><h2>Money in</h2></div><DealList m={m} rows={money} limit={9} /><Link className="more" href={`${base}/capital?scope=@focus`}>Investors and deals</Link></div>
        <div className="cell flush"><div className="cell-h"><h2>Open questions</h2></div><GapList m={m} gaps={gaps} /></div>
      </section>
    </div>
  );
}
