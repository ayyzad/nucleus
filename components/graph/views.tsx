'use client';
/** Ready-made graphs for pages: one entity's surroundings, a flow in columns, a cluster. */
import { useMemo, useState } from 'react';
import { lensRings, splitMoney } from '@/lib/lens';
import type { GEdge, GNode } from '@/lib/types';
import { useCard } from '../Card';
import { useInd } from '../ctx';
import { KIND_LABEL } from '@/lib/kinds';
import { KindMark } from '../ui';
import { FlowGraph } from './FlowGraph';
import { Finder } from '../Finder';
import { columnLayout, egoLayout, type Column } from './layout';
import { Bar } from '../layout';

export function GraphKey({ nodes, edges }: { nodes: GNode[]; edges: GEdge[] }) {
  const { categories } = useInd();
  const kinds = [...new Set(nodes.map(n => n.kind))].filter(k => k !== 'stage');
  const cats = categories.filter(c => edges.some(e => e.cat === c.id));
  return (
    <div className="net-key">
      {kinds.map(k => <span key={k}><KindMark kind={k} />{KIND_LABEL[k]}</span>)}
      {cats.map(c => <span key={c.id}><i style={{ borderColor: `var(${c.color})` }} />{c.label}</span>)}
      {edges.some(e => e.fwd) && <span><b className="sw" />Not yet confirmed</span>}
    </div>
  );
}

/** Whoever the side panel is about stays lit, when they are in this picture. */
const drawnIn = (nodes: GNode[], id: string | null) => (nodes.some(n => n.id === id) ? id : null);

export function EgoGraph({ id, nodes, edges, height = 560 }: { id: string; nodes: GNode[]; edges: GEdge[]; height?: number }) {
  const { lens } = useInd(), card = useCard();
  const own = useMemo(() => edges.filter(e => e.from === id || e.to === id), [edges, id]);
  const layout = useMemo(() => {
    const type = new Map(nodes.map(n => [n.id, n.type])), rings = lensRings(lens, own, id, type.get(id) === 'person');
    const invests = new Set(own.filter(e => e.type === 'INVESTS_IN' && e.to === id).map(e => e.from)), split = type.get(id) !== 'person' && type.get(id) !== 'financing_round';
    return egoLayout(nodes, id, split ? splitMoney(rings, x => invests.has(x), x => type.get(x) === 'financing_round') : rings);
  }, [nodes, own, id, lens]);
  // several lines of one kind to the same side need the words once
  const labels = useMemo(() => {
    if (own.length > 14) return false;
    const at = new Map(layout.placed.map(p => [p.id, p.y])), by = new Map<string, GEdge[]>();
    own.forEach(e => { const k = `${e.type}|${e.from === id}`; by.set(k, [...(by.get(k) ?? []), e]); });
    const y = (e: GEdge) => at.get(e.from === id ? e.to : e.from) ?? 0;
    return new Set([...by.values()].map(l => l.sort((a, b) => y(a) - y(b))[l.length > 2 ? l.length - 1 : 0].id));
  }, [own, layout, id]);
  return (
    <div className="net">
      <div style={{ height }}><FlowGraph embedded nodes={nodes} edges={own} layout={layout} labels={labels} selected={drawnIn(nodes, card.at)} onSelect={x => { if (x !== id) card.open(x); }} /></div>
      <GraphKey nodes={nodes} edges={own} />
    </div>
  );
}

export function FlowColumns({ nodes, edges, columns, height, gap, litLabels, trails }: { nodes: GNode[]; edges: GEdge[]; columns: Column[]; height?: number; gap?: number; litLabels?: boolean; trails?: string[][] }) {
  const card = useCard();
  const layout = useMemo(() => columnLayout(nodes, edges, columns, { gap }), [nodes, edges, columns, gap]);
  if (!nodes.length) return <p className="net empty">Nothing on file yet.</p>;
  const h = height ?? Math.min(860, Math.max(320, Math.max(...columns.map(c => c.ids.length)) * 27 + 90));
  return (
    <div className="net">
      <div style={{ height: h }}><FlowGraph embedded litLabels={litLabels} trails={trails} nodes={nodes} edges={edges} layout={layout} selected={drawnIn(nodes, card.at)} onSelect={x => { if (nodes.find(n => n.id === x)?.type !== 'stage') card.open(x); }} /></div>
      <GraphKey nodes={nodes} edges={edges} />
    </div>
  );
}

/** The routes that belong in one picture. A round may be left out of it; the people, firms and companies may not. */
export const trailsIn = (trails: string[][], nodes: GNode[], shown: GNode[]) => {
  const has = new Set(shown.map(n => n.id)), rounds = new Set(nodes.filter(n => n.type === 'financing_round').map(n => n.id));
  return trails.filter(t => t.every(id => has.has(id) || rounds.has(id))).map(t => t.filter(id => has.has(id)));
};

export interface CapitalView { id: string; name: string; n?: number; columns: Column[] }
/** Who works where, which round they joined and who received it, one company at a time. */
export function CapitalFlow({ nodes, edges, trails, views, start = '' }: { nodes: GNode[]; edges: GEdge[]; trails: string[][]; views: CapitalView[]; start?: string }) {
  const [at, setAt] = useState(start);
  const v = views.find(x => x.id === at) ?? views[0];
  const [ns, es] = useMemo(() => {
    const ids = new Set(v.columns.flatMap(c => c.ids)), col = new Map(v.columns.flatMap((c, i) => c.ids.map(id => [id, i] as const)));
    return [nodes.filter(n => ids.has(n.id)), edges.filter(e => ids.has(e.from) && ids.has(e.to) && col.get(e.from) !== col.get(e.to) && !(e.id.startsWith('s:') && v.columns.some(c => c.id === 'r')))];
  }, [v, nodes, edges]);
  const ways = useMemo(() => trailsIn(trails, nodes, ns), [trails, nodes, ns]);
  const rows = Math.max(...v.columns.map(c => c.ids.length));
  return (
    <>
      <Bar><Finder label="Find a company" value={v.id} onChange={setAt} items={views.map(x => ({ value: x.id, label: x.name, note: x.n ? `${x.n} ${x.n === 1 ? 'backer' : 'backers'}` : undefined }))} empty="No company by that name has a backer on file." /></Bar>
      <FlowColumns key={v.id} trails={ways} nodes={ns} edges={es} columns={v.columns} gap={v.columns.length > 3 ? 120 : 220} height={Math.min(1400, Math.max(340, rows * 30 + 90))} />
    </>
  );
}
