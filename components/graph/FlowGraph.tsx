'use client';
import '@xyflow/react/style.css';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Background, BackgroundVariant, Controls, MiniMap, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow, useViewportStore } from '@xyflow/react';
import { fmtDate, human, relHuman } from '@/lib/format';
import type { GEdge, GNode } from '@/lib/types';
import { useInd } from '../ctx';
import { edgeTypes, nodeTypes, type FlowEdge, type FlowNode } from './nodes';
import { bounds, type Layout } from './layout';

export interface FlowProps {
  nodes: GNode[];
  edges: GEdge[];
  layout: Layout;
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  onOpen?: (id: string) => void;
  /** Entities to keep lit; everything else fades. */
  lit?: Set<string> | null;
  /** Write the link type on every line, or only on the lines named here. */
  labels?: boolean | Set<string>;
  minimap?: boolean;
  /** Let the page scroll when the pointer is over a graph embedded in it. */
  embedded?: boolean;
  children?: ReactNode;
}

const MARK: Record<string, string> = { listed: '--text', private: '--muted', capital: '--c-funding', asset: '--c-ownership', public: '--c-regulatory', person: '--c-person' };

/** Reports zoom in steps, so the graph re-renders only when the level of detail should change. */
function Zoom({ report }: { report: (z: number) => void }) {
  const zoom = useViewportStore(s => Math.round(s.transform[2] * 20) / 20);
  useEffect(() => report(zoom), [zoom, report]);
  return null;
}

// room for the zoom buttons on the right and, around dots, for labels that stick out
const fit = (shape: Layout['shape']) => ({ padding: { top: '20px', bottom: shape === 'dot' ? '34px' : '20px', left: shape === 'dot' ? '84px' : '22px', right: shape === 'dot' ? '84px' : '64px' }, maxZoom: 1.15 }) as const;
const labelScale = (zoom: number) => Math.min(5, Math.max(.7, 1 / Math.max(zoom, .1)));

type Side = 'b' | 't' | 'r' | 'l';
/**
 * Where each dot's name fits at this zoom, most connected first: below, above, right or left of the dot.
 * Names never cover each other; the biggest may cover a dot if there is no free side.
 */
function fitLabels(nodes: FlowNode[], zoom: number, first?: string | null): Map<string, Side> {
  const k = labelScale(zoom), out = new Map<string, Side>();
  const dots = nodes.filter(n => n.type === 'dot').sort((a, b) => +(b.id === first) - +(a.id === first) || (b.width ?? 0) - (a.width ?? 0));
  const marks = dots.map(n => [n.position.x, n.position.y, n.position.x + (n.width ?? 0), n.position.y + (n.height ?? 0)]), kept: number[][] = [];
  const from = Math.min(...marks.map(b => b[0])) - 80 * k, to = Math.max(...marks.map(b => b[2])) + 80 * k; // past this the canvas cuts it off
  dots.forEach((n, i) => {
    const g = (n.data as { n: GNode }).n, [x0, y0, x1, y1] = marks[i];
    const w = ((g.short.length + (g.ticker ? g.ticker.length + 1 : 0)) * 6.6 + 6) * k, h = 17 * k, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const at: Record<Side, number[]> = {
      b: [cx - w / 2, y1 + 5, cx + w / 2, y1 + 5 + h], t: [cx - w / 2, y0 - 5 - h, cx + w / 2, y0 - 5],
      r: [x1 + 7, cy - h / 2, x1 + 7 + w, cy + h / 2], l: [x0 - 7 - w, cy - h / 2, x0 - 7, cy + h / 2],
    };
    const free = (s: Side, over: number[][]) => at[s][0] >= from && at[s][2] <= to && !over.some(b => b[0] < at[s][2] && b[2] > at[s][0] && b[1] < at[s][3] && b[3] > at[s][1]);
    const sides: Side[] = ['b', 't', 'r', 'l'];
    const side = sides.find(s => free(s, kept) && free(s, marks)) ?? (i < 16 ? sides.find(s => free(s, kept)) : undefined);
    if (side) { kept.push(at[side]); out.set(n.id, side); }
  });
  return out;
}

function Inner({ nodes, edges, layout, selected = null, onSelect, onOpen, lit, labels = false, minimap = false, embedded = false, children }: FlowProps) {
  const { categories, asOf } = useInd();
  const { fitView, getZoom, setViewport, setCenter } = useReactFlow();
  const box = useRef<HTMLDivElement>(null);
  const [home, setHome] = useState(1);
  const [hover, setHover] = useState<string | null>(null);
  const [overEdge, setOverEdge] = useState<GEdge | null>(null);
  const byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);

  const base = useMemo((): FlowNode[] => {
    return [
      ...layout.frames.map((f): FlowNode => ({ id: f.id, type: 'frame', position: { x: f.x, y: f.y }, width: f.w, height: f.h, data: { title: f.title, count: f.count }, draggable: false, selectable: false, focusable: false, zIndex: -1 })),
      ...layout.placed.flatMap((p): FlowNode[] => {
        const n = byId.get(p.id);
        if (!n) return [];
        const common = { id: p.id, position: { x: p.x, y: p.y }, width: p.w, height: p.h, ariaLabel: `${n.name}, ${n.deg} links` };
        return [layout.shape === 'card' ? { ...common, type: 'card', data: { n } } : { ...common, type: 'dot', data: { n } }];
      }),
    ];
  }, [layout, byId]);

  const [flow, setFlow, onNodesChange] = useNodesState<FlowNode>(base);
  useEffect(() => {
    setFlow(base);
    const t = requestAnimationFrame(() => requestAnimationFrame(() => { void fitView(fit(layout.shape)).then(async () => {
      // on a phone the whole map would be a smudge: open at a size you can read, and pan from there
      const readable = layout.shape === 'dot' ? .24 : .62;
      if ((box.current?.clientWidth ?? 999) < 640 && getZoom() < readable && layout.placed.length) {
        const b = bounds(layout);
        const tall = Math.min(1, Math.max(readable, ((box.current?.clientHeight ?? 0) - 28) / b.h));
        if (layout.start === 'left') await setViewport({ x: 14 - b.x * tall, y: 14 - b.y * tall, zoom: tall });
        else await setCenter(b.x + b.w / 2, b.y + b.h / 2, { zoom: readable });
      }
      setHome(getZoom());
    }); }));
    return () => cancelAnimationFrame(t);
  }, [base, setFlow, fitView, getZoom, setViewport, setCenter, layout]);

  const [zoom, setZoom] = useState(1);
  const at = hover ?? selected;
  const near = useMemo(() => {
    if (!at || !byId.has(at)) return null;
    const s = new Set([at]);
    edges.forEach(e => { if (e.from === at) s.add(e.to); if (e.to === at) s.add(e.from); });
    return s;
  }, [at, edges, byId]);

  // while something is picked out, only it and its neighbours are named, so their names get the space
  const named = useMemo(() => (layout.shape === 'dot' ? fitLabels(near ? flow.filter(n => near.has(n.id)) : flow, zoom, at) : null), [flow, zoom, layout.shape, near, at]);

  const shown = useMemo(() => flow.map(n => {
    if (n.type === 'frame') return n;
    const on = near ? near.has(n.id) : lit ? lit.has(n.id) : null;
    const className = [on === null ? '' : on ? 'is-hl' : 'is-dim', n.id === selected ? 'is-sel' : '', named?.has(n.id) ? `lb-on lb-${named.get(n.id)}` : ''].filter(Boolean).join(' ');
    return n.className === className ? n : { ...n, className };
  }), [flow, near, lit, selected, named]);

  const links = useMemo((): FlowEdge[] => {
    const have = new Set(layout.placed.map(p => p.id));
    const pair = new Map<string, number>();
    return edges.filter(e => have.has(e.from) && have.has(e.to)).map(e => {
      const k = [e.from, e.to].sort().join('|'), i = pair.get(k) ?? 0;
      pair.set(k, i + 1);
      return { id: e.id, source: e.from, target: e.to, type: 'link', data: { e, shape: layout.shape, label: labels === true || (labels !== false && labels.has(e.id)), bend: i ? Math.ceil(i / 2) * (i % 2 ? 1 : -1) : 0 }, focusable: false };
    });
  }, [edges, layout, labels]);
  const shownLinks = useMemo(() => links.map(l => {
    const on = near ? l.source === at || l.target === at : lit ? lit.has(l.source) && lit.has(l.target) : null;
    return on === null ? l : { ...l, className: on ? 'is-hl' : 'is-dim', zIndex: on ? 5 : 0 };
  }), [links, near, lit, at]);

  const pick = useCallback((id: string) => onSelect?.(id === selected ? null : id), [onSelect, selected]);
  const h = hover ? byId.get(hover) : null;

  return (
    <div ref={box} className={`flow${links.length < 70 ? ' sparse' : ''}`} data-shape={layout.shape} data-lod={zoom < .5 ? 'low' : 'mid'} style={{ ['--inv' as string]: labelScale(zoom) }}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
        {categories.map(c => <marker key={c.id} id={`ar-${c.id}`} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 .8 7 4 0 7.2z" style={{ fill: `var(${c.color})` }} /></marker>)}
      </defs></svg>
      <ReactFlow<FlowNode, FlowEdge>
        nodes={shown} edges={shownLinks} onNodesChange={onNodesChange} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        fitView fitViewOptions={fit(layout.shape)} minZoom={.08} maxZoom={2.6}
        nodesConnectable={false} edgesFocusable={false} deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null}
        zoomOnScroll={!embedded} preventScrolling={!embedded} zoomOnDoubleClick={false} nodeDragThreshold={4}
        onNodeClick={(_, n) => { if (n.type !== 'frame') pick(n.id); }} onNodeDoubleClick={(_, n) => { if (n.type !== 'frame') onOpen?.(n.id); }}
        onNodeMouseEnter={(_, n) => { if (n.type !== 'frame') setHover(n.id); }} onNodeMouseLeave={() => setHover(null)}
        onEdgeMouseEnter={(_, l) => setOverEdge(l.data?.e ?? null)} onEdgeMouseLeave={() => setOverEdge(null)} onPaneClick={() => onSelect?.(null)}
      >
        <Zoom report={setZoom} />
        <Background variant={BackgroundVariant.Dots} gap={28} size={1} color="var(--line)" />
        <Controls showInteractive={false} position="bottom-right" />
        {minimap && zoom > home * 1.25 && <MiniMap position="top-right" pannable zoomable nodeColor={n => (n.type === 'frame' ? 'var(--surface-3)' : `var(${MARK[(n.data as { n: GNode }).n.kind] ?? '--muted'})`)} maskColor="color-mix(in srgb, var(--bg) 62%, transparent)" style={{ width: 168, height: 104 }} />}
      </ReactFlow>
      {(h || overEdge) && (
        <div className="flow-read" role="status">
          {h ? <><b>{h.name}</b>{h.ticker && <span className="tick"> {h.ticker}</span>} <span className="muted">{human(h.type)}, {h.deg} links{h.desc ? `. ${h.desc.length > 150 ? `${h.desc.slice(0, 150)}…` : h.desc}` : ''}</span></>
            : overEdge && <><b>{byId.get(overEdge.from)?.name}</b> {relHuman(overEdge.type)} <b>{byId.get(overEdge.to)?.name}</b> <span className="muted">{human(overEdge.mod)}, {overEdge.conf} confidence{overEdge.note ? `. ${overEdge.note}` : ''}</span></>}
        </div>
      )}
      {children}
      <span className="sr">Data as of {fmtDate(asOf)}</span>
    </div>
  );
}

export function FlowGraph(props: FlowProps) {
  return <ReactFlowProvider><Inner {...props} /></ReactFlowProvider>;
}
