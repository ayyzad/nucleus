'use client';
import '@xyflow/react/style.css';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Toolbar } from '@base-ui/react/toolbar';
import { Background, BackgroundVariant, MiniMap, Panel, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow, useViewportStore, ViewportPortal } from '@xyflow/react';
import { fmtDate, human, relHuman } from '@/lib/format';
import type { GEdge, GNode } from '@/lib/types';
import { useInd } from '../ctx';
import { Icon } from '../ui';
import { edgeTypes, nodeTypes, type FlowEdge, type FlowNode } from './nodes';
import { fitLabels, labelScale, SIDES, type Side } from './labels';
import { along, around, bounds, type Layout } from './layout';

export interface FlowProps {
  nodes: GNode[];
  edges: GEdge[];
  layout: Layout;
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  onOpen?: (id: string) => void;
  /** The size of the canvas, when a new size should be fitted again without a new layout. */
  canvas?: string;
  /** Shows all of a frame that leaves some of its own out. Keep it the same function between renders. */
  onFrame?: (id: string) => void;
  /** Entities to keep lit; everything else fades. */
  lit?: Set<string> | null;
  /** Write the link type on every line, or only on the lines named here. */
  labels?: boolean | Set<string>;
  /** Write the link type on the lines that light up, while there is room. */
  litLabels?: boolean;
  /** Known routes through the graph; hovering lights every route through a name from end to end. */
  trails?: string[][];
  minimap?: boolean;
  /** Let the page scroll when the pointer is over a graph embedded in it. */
  embedded?: boolean;
  /** The research's own map: lines without arrows, and nothing about how sure a link is. */
  bare?: boolean;
  children?: ReactNode;
}

const MARK: Record<string, string> = { listed: '--text', private: '--muted', capital: '--c-funding', asset: '--c-ownership', public: '--c-regulatory', person: '--c-person', topic: '--c-demand', idea: '--accent' };

/** Reports zoom in steps, so the graph re-renders only when the level of detail should change. */
function Zoom({ report }: { report: (z: number) => void }) {
  const zoom = useViewportStore(s => Math.round(s.transform[2] * 20) / 20);
  useEffect(() => report(zoom), [zoom, report]);
  return null;
}

// room for the zoom buttons on the right and, around dots, for labels that stick out
const fit = (shape: Layout['shape']) => ({ padding: { top: '20px', bottom: shape === 'dot' ? '34px' : '20px', left: shape === 'dot' ? '84px' : '22px', right: shape === 'dot' ? '84px' : '64px' }, maxZoom: 1.15 }) as const;

/**
 * To pick something out, one veil fades everything and what is lit is lifted above it. Fading each of a thousand names and
 * lines on its own gives the browser thousands of layers to hold at once, and the page goes black while it catches up.
 */
const OVER = 5;

function Inner({ nodes, edges, layout, selected = null, onSelect, onOpen, onFrame, canvas, lit, labels = false, litLabels = false, trails, minimap = false, embedded = false, bare = false, children }: FlowProps) {
  const { categories, asOf } = useInd();
  const { fitView, getZoom, setViewport, setCenter, zoomIn, zoomOut } = useReactFlow();
  const box = useRef<HTMLDivElement>(null);
  const [home, setHome] = useState(1);
  // what the pointer is on, and the side its name was on when the pointer got there
  const [over, setOver] = useState<{ id: string; side?: Side } | null>(null), hover = over?.id ?? null;
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** A short wait before lighting up and before letting go, so crossing the picture does not flash it at every dot. */
  const point = useCallback((to: { id: string; side?: Side } | null, now = false) => { clearTimeout(wait.current); if (now) setOver(to); else wait.current = setTimeout(() => setOver(to), to ? 70 : 140); }, []);
  useEffect(() => () => clearTimeout(wait.current), []);
  const [overEdge, setOverEdge] = useState<GEdge | null>(null);
  const byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);

  const base = useMemo((): FlowNode[] => {
    return [
      ...layout.frames.map((f): FlowNode => ({ id: f.id, type: 'frame', position: { x: f.x, y: f.y }, width: f.w, height: f.h, data: { title: f.title, count: f.count, left: f.left, open: onFrame && (() => onFrame(f.id.slice(2))) }, draggable: false, selectable: false, focusable: false, zIndex: -1 })),
      ...layout.placed.flatMap((p): FlowNode[] => {
        const n = byId.get(p.id);
        if (!n) return [];
        const common = { id: p.id, position: { x: p.x, y: p.y }, width: p.w, height: p.h, ariaLabel: n.type === 'stage' ? n.name : `${n.name}, ${n.deg} links` };
        return [layout.shape === 'card' ? { ...common, type: 'card', data: { n } } : { ...common, type: 'dot', data: { n } }];
      }),
    ];
  }, [layout, byId, onFrame]);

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
  }, [base, setFlow, fitView, getZoom, setViewport, setCenter, layout, canvas]);

  const [zoom, setZoom] = useState(1);
  const at = hover ?? selected;
  const near = useMemo(() => {
    if (!at || !byId.has(at)) return null;
    return (trails && along(edges, at, trails)) ?? around(edges, at, id => byId.get(id)?.type === 'financing_round');
  }, [at, edges, byId, trails]);

  const rest = useMemo(() => (layout.shape === 'dot' ? fitLabels(flow, zoom) : null), [flow, zoom, layout.shape]);
  const named = useMemo(() => (rest && near && at ? fitLabels(flow, zoom, { at, side: over?.side, near: near.ids, rest }) : rest), [flow, zoom, near, at, over, rest]);

  const shown = useMemo(() => flow.map(n => {
    if (n.type === 'frame') return near || lit ? { ...n, zIndex: OVER, className: 'is-over' } : n;
    const on = near ? near.ids.has(n.id) : !!lit?.has(n.id);
    const className = [on ? 'is-hl' : '', n.id === selected ? 'is-sel' : '', n.id === hover ? 'is-at' : '', named?.has(n.id) ? `lb-on lb-${named.get(n.id)}` : ''].filter(Boolean).join(' ');
    return (n.className ?? '') === className ? n : { ...n, className, ...(on ? { zIndex: OVER + (n.id === hover ? 3 : 2) } : {}) };
  }), [flow, near, lit, selected, hover, named]);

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
    const on = near ? near.links.has(l.id) : lit ? lit.has(l.source) && lit.has(l.target) : false;
    return !on ? l : { ...l, className: 'is-hl', zIndex: OVER + 1, ...(litLabels && near && near.links.size <= 8 ? { data: { ...l.data!, label: true } } : {}) };
  }), [links, near, lit, litLabels]);

  const all = useMemo(() => bounds(layout), [layout]);

  const pick = useCallback((id: string) => onSelect?.(id === selected ? null : id), [onSelect, selected]);
  const h = hover ? byId.get(hover) : null;
  // what is under the pointer is described where the key sits, below the picture, so it never covers a name
  const under = h || overEdge ? box.current?.closest('.net') : null;

  return (
    <div ref={box} className={`flow${links.length < 70 ? ' sparse' : ''}${hover ? ' over' : ''}`} data-shape={layout.shape} data-lod={zoom < .5 ? 'low' : 'mid'} style={{ ['--inv' as string]: labelScale(zoom) }}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
        {!bare && categories.map(c => <marker key={c.id} id={`ar-${c.id}`} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 .8 7 4 0 7.2z" style={{ fill: `var(${c.color})` }} /></marker>)}
      </defs></svg>
      <ReactFlow<FlowNode, FlowEdge>
        nodes={shown} edges={shownLinks} onNodesChange={onNodesChange} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        fitView fitViewOptions={fit(layout.shape)} minZoom={.08} maxZoom={2.6}
        nodesConnectable={false} edgesFocusable={false} deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null}
        zoomOnScroll={!embedded} preventScrolling={!embedded} zoomOnDoubleClick={false} nodeDragThreshold={4}
        onNodeClick={(_, n) => { if (n.type !== 'frame') pick(n.id); }} onNodeDoubleClick={(_, n) => { if (n.type !== 'frame') onOpen?.(n.id); }}
        onNodeMouseEnter={(_, n) => { if (n.type !== 'frame') point({ id: n.id, side: SIDES.find(s => n.className?.includes(`lb-${s}`)) }, !!hover); }} onNodeMouseLeave={() => point(null)}
        onEdgeMouseEnter={(_, l) => setOverEdge(l.data?.e ?? null)} onEdgeMouseLeave={() => setOverEdge(null)} onPaneClick={() => onSelect?.(null)}
      >
        <Zoom report={setZoom} />
        <ViewportPortal><div className={`veil${near || lit ? ' on' : ''}`} style={{ left: all.x - 2000, top: all.y - 2000, width: all.w + 4000, height: all.h + 4000 }} /></ViewportPortal>
        <Background variant={BackgroundVariant.Dots} gap={28} size={1} color="var(--line)" />
        <Panel position="bottom-right"><Toolbar.Root className="zoom" orientation="vertical" aria-label="Zoom">{([['Zoom in', 'plus', () => zoomIn()], ['Zoom out', 'minus', () => zoomOut()], ['Fit the whole graph', 'expand', () => fitView(fit(layout.shape))]] as const).map(([l, icon, go]) => <Toolbar.Button key={l} aria-label={l} onClick={() => void go()}><Icon name={icon} /></Toolbar.Button>)}</Toolbar.Root></Panel>
        {minimap && zoom > home * 1.25 && <MiniMap position="top-right" pannable zoomable nodeColor={n => (n.type === 'frame' ? 'var(--surface-3)' : `var(${MARK[(n.data as { n: GNode }).n.kind] ?? '--muted'})`)} maskColor="color-mix(in srgb, var(--bg) 62%, transparent)" style={{ width: 168, height: 104 }} />}
      </ReactFlow>
      {under && createPortal(
        <div className="flow-read" role="status">
          {h ? <><b>{h.name}</b>{h.ticker && <span className="tick"> {h.ticker}</span>} {h.type !== 'stage' && <span className="muted">{human(h.type)}, {h.deg} {h.deg === 1 ? 'link' : 'links'}{h.desc ? `. ${h.desc.length > 150 ? `${h.desc.slice(0, 150)}…` : h.desc}` : ''}</span>}</>
            : overEdge && <><b>{byId.get(overEdge.from)?.name}</b> {overEdge.say ? 'to' : overEdge.verb ?? relHuman(overEdge.type)} <b>{byId.get(overEdge.to)?.name}</b>{overEdge.say && ` ${overEdge.say}`} {!bare && <span className="muted">{human(overEdge.mod)}, {overEdge.conf} confidence{overEdge.note ? `. ${overEdge.note}` : ''}</span>}</>}
        </div>, under)}
      {children}
      <span className="sr">Data as of {fmtDate(asOf)}</span>
    </div>
  );
}

export function FlowGraph(props: FlowProps) {
  return <ReactFlowProvider><Inner {...props} /></ReactFlowProvider>;
}
