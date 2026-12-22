'use client';
/** Ready-made graphs for pages: one entity's surroundings, a flow in columns, a cluster. */
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { lensRings } from '@/lib/lens';
import type { GEdge, GNode } from '@/lib/types';
import { useInd } from '../ctx';
import { KIND_LABEL } from '@/lib/kinds';
import { KindMark } from '../ui';
import { FlowGraph } from './FlowGraph';
import { Pick } from '../DataTable';
import { columnLayout, egoLayout, type Column } from './layout';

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

export function EgoGraph({ id, nodes, edges, height = 560 }: { id: string; nodes: GNode[]; edges: GEdge[]; height?: number }) {
  const { base, lens } = useInd();
  const router = useRouter();
  const own = useMemo(() => edges.filter(e => e.from === id || e.to === id), [edges, id]);
  const layout = useMemo(() => egoLayout(nodes, id, lensRings(lens, own, id, nodes.find(n => n.id === id)?.type === 'person')), [nodes, own, id, lens]);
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
      <div style={{ height }}><FlowGraph embedded nodes={nodes} edges={own} layout={layout} labels={labels} onSelect={x => { if (x && x !== id) router.push(`${base}/entities/${x}`); }} /></div>
      <GraphKey nodes={nodes} edges={own} />
    </div>
  );
}

export function FlowColumns({ nodes, edges, columns, height, gap }: { nodes: GNode[]; edges: GEdge[]; columns: Column[]; height?: number; gap?: number }) {
  const { base } = useInd();
  const router = useRouter();
  const layout = useMemo(() => columnLayout(nodes, edges, columns, { gap }), [nodes, edges, columns, gap]);
  if (!nodes.length) return <p className="net empty">Nothing on file yet.</p>;
  const h = height ?? Math.min(860, Math.max(320, Math.max(...columns.map(c => c.ids.length)) * 27 + 90));
  return (
    <div className="net">
      <div style={{ height: h }}><FlowGraph embedded nodes={nodes} edges={edges} layout={layout} onSelect={x => { if (x) router.push(`${base}/entities/${x}`); }} /></div>
      <GraphKey nodes={nodes} edges={edges} />
    </div>
  );
}

export interface CapitalView { id: string; name: string; columns: Column[] }
/** Who works where, which round they joined and who received it, one company at a time. */
export function CapitalFlow({ nodes, edges, views, start = '' }: { nodes: GNode[]; edges: GEdge[]; views: CapitalView[]; start?: string }) {
  const [at, setAt] = useState(start);
  const v = views.find(x => x.id === at) ?? views[0];
  const [ns, es] = useMemo(() => {
    const ids = new Set(v.columns.flatMap(c => c.ids)), col = new Map(v.columns.flatMap((c, i) => c.ids.map(id => [id, i] as const)));
    return [nodes.filter(n => ids.has(n.id)), edges.filter(e => ids.has(e.from) && ids.has(e.to) && col.get(e.from) !== col.get(e.to))];
  }, [v, nodes, edges]);
  const rows = Math.max(...v.columns.map(c => c.ids.length));
  return (
    <>
      <div className="filters"><Pick label={views[0].name} value={v === views[0] ? '' : v.id} onChange={setAt} options={views.slice(1).map(x => [x.id, x.name])} /></div>
      <FlowColumns key={v.id} nodes={ns} edges={es} columns={v.columns} gap={v.columns.length > 3 ? 120 : 220} height={Math.min(1400, Math.max(340, rows * 30 + 90))} />
    </>
  );
}
