'use client';
/** The money, from either end: pick a company, or look up a fund, a company, a person, a lender or an agency that put money in. */
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Combobox } from '@base-ui/react/combobox';
import type { GEdge, GNode } from '@/lib/types';
import { Choose } from './controls';
import { useInd } from './ctx';
import { CapitalFlow, FlowColumns, trailsIn, type CapitalView } from './graph/views';
import type { Column } from './graph/layout';
import { useFilters } from './store';
import { Ent, type EntLite } from './ui';
import { Bar, Cell, Grid, Stack } from './layout';
import { HeadRow, Row, Table } from './Table';

interface Name { id: string; name: string }
export interface Look extends Name {
  group: string; what: string | null; n: number; columns: Column[];
  stakes: (EntLite & { via: Name | null; rounds: (Name & { lead: boolean })[]; people: Name[] })[];
  staff: Name[]; mates: (Name & { n: number })[]; more: number; news: { key: string; date: string; title: string }[];
}
const TABS = [['company', 'Company'], ['Funds', 'Funds'], ['Individuals', 'Individuals'], ['Strategic', 'Companies that invest'], ['Lenders', 'Lenders'], ['Government', 'Government']] as const;

export function InvestorLookup({ nodes, edges, trails, views, looks, start }: { nodes: GNode[]; edges: GEdge[]; trails: string[][]; views: CapitalView[]; looks: Look[]; start: string }) {
  const { f, set } = useFilters({ by: 'company', who: '' }), [q, setQ] = useState('');
  const list = looks.filter(x => x.group === f.by), hits = list.filter(x => x.name.toLowerCase().includes(q.trim().toLowerCase())), x = list.find(y => y.id === f.who) ?? hits[0] ?? list[0];
  return (
    <>
      <Bar><Choose label="Look up by" value={f.by} onChange={by => { setQ(''); set({ by, who: '' }); }} options={TABS.filter(([v]) => v === 'company' || looks.some(y => y.group === v)).map(([v, l]) => [v as string, v === 'company' ? l : `${l} (${looks.filter(y => y.group === v).length})`] as const)} /></Bar>
      {!x ? <CapitalFlow nodes={nodes} edges={edges} trails={trails} views={views} start={start} /> : (
        <div className="look">
          <div className="look-list">
            <Combobox.Root inline open items={list} filteredItems={hits} value={x} itemToStringLabel={(y: Look) => y.name} isItemEqualToValue={(a: Look, b: Look) => a.id === b.id} inputValue={q} onInputValueChange={(v, e) => { if (e.reason === 'input-change') setQ(v); }} onValueChange={y => { if (y) set({ who: y.id }); }}>
              <Combobox.Input className="inp" placeholder="Find a name" aria-label="Find a name" />
              <Combobox.Empty><p className="muted small nil">Nobody by that name here.</p></Combobox.Empty>
              <Combobox.List className="look-names">{(y: Look) => <Combobox.Item key={y.id} value={y} className="pick-one"><span>{y.name}</span><span className="num muted" aria-label={`${y.n} ${y.n === 1 ? 'company' : 'companies'}`}>{y.n}</span></Combobox.Item>}</Combobox.List>
            </Combobox.Root>
          </div>
          <One key={x.id} x={x} nodes={nodes} edges={edges} trails={trails} />
        </div>)}
    </>
  );
}

function One({ x, nodes, edges, trails }: { x: Look; nodes: GNode[]; edges: GEdge[]; trails: string[][] }) {
  const { base } = useInd(), link = (n: Name) => <Link className="link" prefetch={false} href={`${base}/entities/${n.id}`}>{n.name}</Link>;
  const row = (ns: Name[]) => ns.map((n, i) => <span key={n.id}>{i > 0 && ', '}{link(n)}</span>);
  const [ns, es] = useMemo(() => {
    const col = new Map(x.columns.flatMap((c, i) => c.ids.map(id => [id, i] as const)));
    // a round leads to its company, so a second line straight there says nothing
    return [nodes.filter(n => col.has(n.id)), edges.filter(e => col.has(e.from) && col.has(e.to) && col.get(e.from) !== col.get(e.to) && !e.id.startsWith('s:'))];
  }, [x, nodes, edges]);
  const ways = useMemo(() => trailsIn(trails, nodes, ns), [trails, nodes, ns]);
  const own = x.group === 'Individuals', people = !own && x.stakes.some(s => s.people.length);
  return (
    <div className="look-main">
      <Stack><h3>{link(x)}</h3>{x.what && <p className="small muted">{x.what}</p>}</Stack>
      <FlowColumns trails={ways} nodes={ns} edges={es} columns={x.columns} gap={x.columns.length > 3 ? 90 : 150} height={Math.min(900, Math.max(260, Math.max(...x.columns.map(c => c.ids.length)) * 34 + 90))} />
      <Table><thead><HeadRow><th>Company</th><th>Rounds</th>{(own || people) && <th>{own ? 'For' : 'Who did it'}</th>}</HeadRow></thead><tbody>{x.stakes.map((s, i) => <Row key={i}><td><Ent {...s} /></td><td>{s.rounds.length ? s.rounds.map((r, j) => <span key={r.id}>{j > 0 && ', '}{link(r)}{r.lead && ' (led)'}</span>) : <span className="none">Round not stated</span>}</td>{own ? <td>{s.via ? link(s.via) : 'Own money'}</td> : people && <td>{s.people.length ? row(s.people) : <span className="none">–</span>}</td>}</Row>)}</tbody></Table>
      <Grid cols={2}>
        <Cell title="News about their companies">{x.news.length ? <ul className="rows">{x.news.map(n => <li className="ev" key={n.key}><span className="d num">{n.date}</span><Link className="link" prefetch={false} href={`${base}/news/${n.key}`}>{n.title}</Link></li>)}</ul> : <p className="muted">Nothing recent on file.</p>}</Cell>
        <Cell title="In the same companies">{x.mates.length ? <p>{x.mates.map((n, i) => <span key={n.id}>{i > 0 && ', '}{link(n)}{n.n > 1 && <span className="muted"> ({n.n})</span>}</span>)}{x.more > 0 && <span className="muted"> and {x.more} more</span>}</p> : <p className="muted">Nobody else on file.</p>}
          {x.staff.length > 0 && <><h2 className="sub">People there</h2><p>{row(x.staff)}</p></>}</Cell>
      </Grid>
    </div>
  );
}
