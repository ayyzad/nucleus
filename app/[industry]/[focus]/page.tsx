import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CapacityChart, DealList, EventList, GapList, Helpers, Particle } from '@/components/blocks';
import { FlowColumns } from '@/components/graph/views';
import { NetworkExplorer } from '@/components/graph/NetworkExplorer';
import { Tip } from '@/components/controls';
import { Badge, Ent } from '@/components/ui';
import { ent } from '@/lib/ent';
import { capacityBars, pairings, supplyFlow, type Party } from '@/lib/focus';
import { human } from '@/lib/format';
import { backers, deals, listedWaysIn, peopleRows, roundName } from '@/lib/invest';
import { load, onFirstVisit, type PageProps } from '@/lib/page';
import { Cell, Grid, Head, Section, Many } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';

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

  const flow = supplyFlow(m, f);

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
    ? <Many>{list.map(x => <span key={x.id}><Ent {...ent(m, x.id, true)} focus={false} fwd={x.fwd} />{x.note && <div className="xs muted">{x.note}</div>}</span>)}</Many>
    : <span className="none">–</span>);

  return (
    <div className="page">
      <Grid as="section" cols="hero">
        <Cell className="lead">
          <div><h1>{f.headline}</h1><p className="muted" style={{ maxWidth: '46ch' }}>{f.description}</p></div>
          {main && <><div className="duel">
            <span className="v num hot">{main.running}</span><span className="v num">{main.announced}</span><span />
            <span className="l">{main.unit} of capacity running</span><span className="l">{main.unit} announced</span>
          </div>
          <p className="muted small" style={{ maxWidth: '60ch' }}>{main.running > 0 && main.announced > main.running ? <>Announced capacity is {Math.round(main.announced / main.running)} times what runs today, across</> : 'Across'} the {main.bars.length} {main.bars.length === 1 ? 'plant' : 'plants'} that report in {main.unit}.</p></>}
        </Cell>
        {f.layers && <Cell style={{ display: 'grid', alignItems: 'center' }}><Particle layers={f.layers} /></Cell>}
      </Grid>

      <Section title={f.pairing.title} note={`Read it left to right, and hover a name to follow its route. Dashed means planned or not yet confirmed.${f.pairing.note ? ` ${f.pairing.note}` : ''}`}>
        <FlowColumns {...flow} gap={150} height={390} litLabels />
        <Table look="dense">
          <thead><HeadRow><th>{L.user}</th><th className="r">Output</th><th>Status</th><th>{L.maker}</th><th>{L.input}</th><th>{L.allocation}</th><th>{L.buyer}</th><th>Listed ways in</th></HeadRow></thead>
          <tbody>{rows.map(r => (
            <Row key={r.id}>
              <td><Ent {...ent(m, r.id)} focus={false} />{r.designs.length > 0 && <div className="xs muted">{r.designs.map(d => m.get(d).name).join(', ')}</div>}</td>
              <td className="r num nowrap">{r.output ?? <span className="none">–</span>}</td><td className="nowrap"><Badge v={r.status} /></td>
              <td data-l={L.maker}>{parties(r.makers)}</td><td data-l={L.input}>{parties(r.inputs)}</td>
              <td data-l={L.allocation}>{r.allocations.length ? <Many>{r.allocations.map(a => <div key={a}>{a}</div>)}</Many> : <span className="none">–</span>}</td>
              <td data-l={L.buyer}>{parties(r.buyers)}</td>
              <td>{r.listed.length ? <span className="tags">{r.listed.map(id => <Tip key={id} className="tick" href={`${base}/entities/${id}`} text={m.get(id).name}>{m.nodeById.get(id)!.ticker}</Tip>)}</span> : <span className="none">–</span>}</td>
            </Row>))}</tbody>
        </Table>
      </Section>

      {caps.length > 0 && <section className={`cells ${caps.length > 1 ? 'c2' : ''}`}>{caps.map(c => <Cell key={c.id}><CapacityChart m={m} c={c} /></Cell>)}</section>}

      <Grid as="section" cols={2}>
        <Cell flush title="Coming up" action={<span className="muted small">{upcoming.length} dates</span>}><EventList m={m} rows={[...late, ...upcoming]} limit={7} /><Link className="more" href={`${base}/events?scope=@focus`}>All {f.name} events</Link></Cell>
        <Cell flush title="Latest developments" action={<span className="muted small">{past.length} so far</span>}><EventList m={m} rows={past} limit={7} /><Link className="more" href={`${base}/events?scope=@focus&phase=past`}>All that has happened</Link></Cell>
      </Grid>

      {repeat.length > 0 && <Section title={`Who is betting on more than one ${f.name} company`} note={`${funders.length} private backers have money in the ${f.name} chain. These ${repeat.length} are in at least two of its companies, with the person a source ties to each one.`}>
        <Table><thead><HeadRow><th>Investor</th><th>Company</th><th>Rounds</th><th>People on it</th></HeadRow></thead>
          <tbody>{repeat.flatMap(b => inCore(b).map((x, i) => <Row key={b.id + x.company} className={i ? 'cont' : undefined}><td>{i === 0 && <Ent {...ent(m, b.id)} focus={false} />}</td><td><Ent {...ent(m, x.company)} focus={false} /></td>
            <td>{x.rounds.length ? x.rounds.map((q, k) => <span key={q.id}>{k > 0 && ', '}<Link className="link nowrap" prefetch={false} href={`${base}/entities/${q.id}`}>{roundName(m, q.id)}</Link>{q.lead && ' (lead)'}</span>) : <span className="none">{m.get(x.company).entity_type === 'company' ? 'Round not named' : 'Backs the project'}</span>}</td>
            <td className="wide">{b.group === 'Individuals' ? <span className="muted">Own money</span> : <Helpers m={m} list={x.people} />}</td></Row>))}</tbody></Table>
        <p><Link className="link" href={`${base}/capital?scope=@focus`}>Every {f.name} investor, round and person</Link></p>
      </Section>}

      <Section title={`The ${f.name} network`} note="Makers, reactors, plants, lead and repeat investors, founders, board members and the government programs they depend on. Click anyone to see their links; double-click to open their profile.">
        <NetworkExplorer about nodes={around.nodes} edges={around.edges} view="force" height={680} />
      </Section>

      <Section title="Who is in it, and how to get exposure" note="Listed first. For companies with no ticker on file, the last column lists the public companies that own, fund, supply or partner with them.">
        <Table>
          <thead><HeadRow><th>Company</th><th>Country</th><th>What it does</th><th>Status</th><th className="r">Links</th><th>Listed ways in</th></HeadRow></thead>
          <tbody>{players.map(n => { const ways = n.ticker ? [] : listedWaysIn(m, n.id).slice(0, 5); return (
            <Row key={n.id}><td><Ent {...ent(m, n.id)} focus={false} /></td><td>{n.cc ?? <span className="none">–</span>}</td><td className="wide muted">{n.desc ?? n.roles.map(human).join(', ')}</td><td className="nowrap"><Badge v={n.op} /></td><td className="r num" data-l="Links">{n.deg}</td>
              <td>{n.ticker ? <span className="tick">{n.ticker}{m.get(n.id).listing?.exchange ? `, ${m.get(n.id).listing!.exchange}` : ''}</span> : ways.length ? <Many>{ways.map(w => <span key={w.id} className="nowrap"><Tip className="tick" href={`${base}/entities/${w.id}`} text={m.get(w.id).name}>{m.nodeById.get(w.id)!.ticker}</Tip> <span className="xs muted">{w.how.toLowerCase()}{w.pct ? ` ${Math.round(w.pct)}%` : ''}</span></span>)}</Many> : <span className="none">{m.get(n.id).status.ownership_status === 'unknown' ? 'Own listing not recorded' : 'None on file'}</span>}</td></Row>); })}</tbody>
        </Table>
      </Section>

      <Grid as="section" cols={3}>
        <Cell flush title="Who runs it"><ul className="rows">{runs.slice(0, 12).map(x => <li key={x.id}><Ent {...ent(m, x.id)} focus={false} /><span className="xs muted">{x.posts.filter(q => q.now && !q.board).map(q => [q.title, m.nodeById.get(q.org)!.short].filter(Boolean).join(', ')).join('; ')}</span></li>)}</ul><Link className="more" href={`${base}/people?scope=@focus`}>All {people.length} people around {f.name}</Link></Cell>
        <Cell flush title="Money in"><DealList m={m} rows={money} limit={9} /><Link className="more" href={`${base}/capital?scope=@focus`}>Investors and deals</Link></Cell>
        <Cell flush title="Open questions"><GapList m={m} gaps={gaps} /></Cell>
      </Grid>
    </div>
  );
}
