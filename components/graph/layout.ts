/** Pure layout functions: graph in, positions out. No React, so they can be tested on their own. */
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';
import type { LaneLite } from '../ctx';
import type { GEdge, GNode } from '@/lib/types';

export interface Placed { id: string; x: number; y: number; w: number; h: number }
/** `left` is how many of its own a frame leaves out. */
export interface Frame { id: string; title: string; count: number; left?: number; x: number; y: number; w: number; h: number }
/** `start: 'left'` means it reads from its left edge, so a small screen opens there instead of in the middle. */
export interface Layout { shape: 'card' | 'dot'; placed: Placed[]; frames: Frame[]; start?: 'left' }

export const CARD = { w: 176, h: 32, gap: 7 };
const HEAD = 46, PAD = 12, GUT = 26;

const byWeight = (a: GNode, b: GNode) => +b.focus - +a.focus || b.deg - a.deg || a.name.localeCompare(b.name);

/** Pack cards into a frame, filling columns top to bottom. A frame is never narrower than its title. */
function pack(id: string, title: string, list: GNode[], x: number, y: number, rows: number, cardW = CARD.w): { frame: Frame; placed: Placed[] } {
  const cols = Math.max(1, Math.ceil(list.length / rows));
  const used = Math.min(rows, Math.max(1, list.length));
  const placed = list.map((n, i): Placed => ({
    id: n.id, w: cardW, h: CARD.h, x: x + PAD + Math.floor(i / rows) * (cardW + CARD.gap), y: y + HEAD + (i % rows) * (CARD.h + CARD.gap),
  }));
  return { placed, frame: { id: `f:${id}`, title, count: list.length, x, y, w: Math.max(PAD * 2 + cols * cardW + (cols - 1) * CARD.gap, title.length * 11 + 60), h: HEAD + used * (CARD.h + CARD.gap) - CARD.gap + PAD } };
}

export function bounds(l: Layout) {
  const all = [...l.placed, ...l.frames];
  const x = Math.min(...all.map(b => b.x)), y = Math.min(...all.map(b => b.y));
  return { x, y, w: Math.max(...all.map(b => b.x + b.w)) - x || 1, h: Math.max(...all.map(b => b.y + b.h)) - y || 1 };
}

/** Try each option and keep the one that can be drawn largest in a canvas of this shape. */
function largest(options: number[], make: (n: number) => Layout, aspect: number): Layout {
  let best: Layout | null = null, top = -1;
  for (const n of options) {
    const l = make(n);
    if (!l.placed.length) return l;
    const b = bounds(l), scale = Math.min(aspect / b.w, 1 / b.h);
    if (scale > top) { top = scale; best = l; }
  }
  return best!;
}
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const under = (l: LaneLite) => l.kind === 'band' || l.kind === 'support';
/** The supply chain left to right, with the supporting steps, capital, government and people running underneath. */
export const chainLayout = (nodes: GNode[], lanes: LaneLite[], aspect = 1.6) => largest(range(6, 34), rows => chainAt(nodes, lanes, rows), aspect);

function chainAt(nodes: GNode[], lanes: LaneLite[], rows: number): Layout {
  const frames: Frame[] = [], placed: Placed[] = [];
  const of = (id: string) => nodes.filter(n => n.lane === id && n.type !== 'stage').sort(byWeight);
  const chain = lanes.filter(l => !under(l) && of(l.id).length); // a filter can empty a step; its number still shows the gap
  let x = 0;
  for (const l of chain) {
    const p = pack(l.id, `${l.index}. ${l.name}`, of(l.id), x, 0, rows);
    frames.push(p.frame); placed.push(...p.placed);
    x += p.frame.w + GUT;
  }
  const width = Math.max(x - GUT, 4 * (CARD.w + CARD.gap));
  const tall = Math.max(0, ...frames.map(f => f.h));
  frames.forEach(f => { f.h = tall; });
  const bands = lanes.filter(under).map(l => ({ l, list: of(l.id) })).filter(b => b.list.length);
  const cells = bands.reduce((s, b) => s + b.list.length, 0);
  const slots = Math.floor((width - bands.length * PAD * 2 - (bands.length - 1) * GUT) / (CARD.w + CARD.gap));
  const bandRows = Math.max(3, Math.ceil(cells / Math.max(1, slots - bands.length)));
  let bx = 0;
  const start = frames.length;
  for (const b of bands) {
    const p = pack(b.l.id, b.l.name, b.list, bx, tall + GUT * 1.6, bandRows);
    frames.push(p.frame); placed.push(...p.placed);
    bx += p.frame.w + GUT;
  }
  const bandH = Math.max(0, ...frames.slice(start).map(f => f.h));
  frames.slice(start).forEach(f => { f.h = bandH; });
  return { shape: 'card', placed, frames, start: 'left' };
}

/** The size names are drawn at when a picture has room for a few of them only. */
const READ = .85;
/**
 * The same steps when there are too many names to read: the most linked ones of each, at a size that stays readable in a
 * canvas this large. Steps run left to right and on into the next row; every frame says how many it leaves out.
 */
export function shortLayout(nodes: GNode[], groups: { id: string; title: string; of: (n: GNode) => boolean }[], canvas: { w: number; h: number }): Layout {
  const list = groups.map(g => ({ ...g, all: nodes.filter(n => n.type !== 'stage' && g.of(n)).sort((a, b) => b.deg - a.deg || a.name.localeCompare(b.name)) })).filter(g => g.all.length);
  const gut = 14, w = PAD * 2 + CARD.w + gut, wide = canvas.w - 86, high = canvas.h - 40;
  // the largest names first, and then as many of them as fit
  const [cols, rows] = range(3, Math.max(3, list.length)).filter(c => canvas.w >= 640 || c === 3).map(c => {
    const lines = Math.ceil(list.length / c), tall = (high / READ - (lines - 1) * gut) / lines;
    const r = Math.max(3, Math.min(12, Math.floor((tall - HEAD - PAD + CARD.gap) / (CARD.h + CARD.gap))));
    const scale = Math.min(READ, wide / (c * w - gut), high / (lines * (HEAD + PAD + r * (CARD.h + CARD.gap) - CARD.gap + gut) - gut));
    return [c, r, scale * 1000 + Math.min(r, 12)] as const;
  }).reduce((p, x) => (x[2] > p[2] ? x : p));
  const frames: Frame[] = [], placed: Placed[] = [];
  let y = 0;
  for (let i = 0; i < list.length; i += cols) {
    const line = list.slice(i, i + cols).map((g, c) => { const p = pack(g.id, g.title, g.all.slice(0, rows), c * w, y, rows); return { ...p, frame: { ...p.frame, w: w - gut, count: g.all.length, left: Math.max(0, g.all.length - rows) } }; });
    const h = Math.max(...line.map(p => p.frame.h));
    line.forEach(p => { frames.push({ ...p.frame, h }); placed.push(...p.placed); });
    y += h + gut;
  }
  return { shape: 'card', placed, frames, start: 'left' };
}
export const steps = (lanes: LaneLite[]) => [...lanes.filter(l => !under(l)), ...lanes.filter(under)].map(l => ({ id: l.id, title: under(l) ? l.name : `${l.index}. ${l.name}`, of: (n: GNode) => n.lane === l.id }));
export const sorts = (nodes: GNode[], label: (g: string) => string) => {
  const many = new Map<string, number>();
  nodes.forEach(n => { if (n.type !== 'stage') many.set(n.group, (many.get(n.group) ?? 0) + 1); });
  return [...many].sort((a, b) => b[1] - a[1]).map(([id]) => ({ id, title: label(id), of: (n: GNode) => n.group === id }));
};

/** Everything sorted by what it is: miners, enrichers, funds, agencies… */
export const groupLayout = (nodes: GNode[], label: (g: string) => string, aspect = 1.6) => largest(range(2, 10), cols => groupAt(nodes, label, cols), aspect);

function groupAt(nodes: GNode[], label: (g: string) => string, cols: number): Layout {
  const groups = new Map<string, GNode[]>();
  nodes.filter(n => n.type !== 'stage').forEach(n => groups.set(n.group, [...(groups.get(n.group) ?? []), n]));
  const list = [...groups].sort((a, b) => b[1].length - a[1].length);
  const w = PAD * 2 + CARD.w + GUT;
  const heights = Array(cols).fill(0);
  const frames: Frame[] = [], placed: Placed[] = [];
  for (const [g, ns] of list) {
    const c = heights.indexOf(Math.min(...heights));
    const p = pack(g, label(g), [...ns].sort(byWeight), c * w, heights[c], 999);
    frames.push(p.frame); placed.push(...p.placed);
    heights[c] += p.frame.h + GUT;
  }
  return { shape: 'card', placed, frames, start: 'left' };
}

type Sim = SimulationNodeDatum & { id: string; r: number; lane: number };

/** Free network. Position follows links, with a light pull so the chain still reads left to right. */
export function forceLayout(nodes: GNode[], links: GEdge[], lanes: LaneLite[], center?: string, aspect = 1.6): Layout {
  const have = new Set(nodes.map(n => n.id));
  const edges = links.filter(e => have.has(e.from) && have.has(e.to));
  const laneX = new Map(lanes.filter(l => !under(l)).map((l, i, a) => [l.id, (i / Math.max(1, a.length - 1) - .5)]));
  const deg = new Map<string, number>();
  edges.forEach(e => { deg.set(e.from, (deg.get(e.from) ?? 0) + 1); deg.set(e.to, (deg.get(e.to) ?? 0) + 1); });
  const spread = 140 * Math.sqrt(nodes.length);
  const sim: Sim[] = nodes.map((n, i) => {
    const a = i * 2.39996, rad = 26 * Math.sqrt(i + 1);
    const lx = laneX.get(n.lane) ?? 0;
    return { id: n.id, r: 9 + Math.sqrt(deg.get(n.id) ?? 0) * 3.6, lane: lx, x: lx * spread + Math.cos(a) * rad, y: Math.sin(a) * rad };
  });
  const c = center && sim.find(s => s.id === center);
  if (c) { c.fx = 0; c.fy = 0; }
  forceSimulation(sim)
    .force('link', forceLink<Sim, { source: string; target: string }>(edges.map(e => ({ source: e.from, target: e.to }))).id(d => d.id).distance(95).strength(.16))
    .force('charge', forceManyBody<Sim>().strength(d => -330 - d.r * 14).distanceMax(900))
    .force('hit', forceCollide<Sim>(d => d.r + 26).strength(.9))
    .force('x', forceX<Sim>(d => (center ? 0 : d.lane * spread)).strength(center ? .025 : .06))
    .force('y', forceY<Sim>(0).strength(center ? .06 : .1))
    .stop().tick(nodes.length > 120 ? 260 : 340);
  // stretch the short axis to fill the canvas: it only moves dots apart, so nothing new can touch
  const xs = sim.map(s => s.x!), ys = sim.map(s => s.y!);
  const w = Math.max(...xs) - Math.min(...xs) || 1, h = Math.max(...ys) - Math.min(...ys) || 1;
  const kx = Math.min(2.4, Math.max(1, (h * aspect) / w)), ky = Math.min(2.4, Math.max(1, w / aspect / h));
  return { shape: 'dot', frames: [], placed: sim.map(s => ({ id: s.id, w: s.r * 2, h: s.r * 2, x: s.x! * kx - s.r, y: s.y! * ky - s.r })) };
}

export interface Column { id: string; title: string; ids: string[] }

/** Named columns, left to right: money flows, career moves, paths. */
export function columnLayout(nodes: GNode[], edges: GEdge[], columns: Column[], opts: { frames?: boolean; gap?: number; cardW?: number } = {}): Layout {
  const { gap = 150, cardW = 200 } = opts;
  const by = new Map(nodes.map(n => [n.id, n]));
  const cols = columns.map(c => ({ ...c, ids: c.ids.filter(id => by.has(id)) })).filter(c => c.ids.length);
  // two barycentre sweeps each way keep linked cards level with each other
  const at = new Map<string, number>();
  const index = () => cols.forEach(c => c.ids.forEach((id, i) => at.set(id, (i + .5) / c.ids.length)));
  const next = new Map<string, string[]>();
  edges.forEach(e => { next.set(e.from, [...(next.get(e.from) ?? []), e.to]); next.set(e.to, [...(next.get(e.to) ?? []), e.from]); });
  index();
  for (let k = 0; k < 4; k++) {
    for (const c of k % 2 ? [...cols].reverse() : cols) {
      const own = new Set(c.ids);
      const mean = new Map(c.ids.map(id => {
        const ns = (next.get(id) ?? []).filter(x => at.has(x) && !own.has(x));
        return [id, ns.length ? ns.reduce((s, x) => s + at.get(x)!, 0) / ns.length : at.get(id)!];
      }));
      c.ids.sort((a, b) => mean.get(a)! - mean.get(b)!);
      index();
    }
  }
  const tall = Math.max(...cols.map(c => c.ids.length));
  const step = CARD.h + 9;
  const frames: Frame[] = [], placed: Placed[] = [];
  cols.forEach((c, i) => {
    const x = i * (cardW + PAD * 2 + gap);
    // shorter columns spread out rather than bunch at the top
    const s = c.ids.length > 1 ? Math.min(((tall - 1) * step) / (c.ids.length - 1), step * 3) : step;
    const top = HEAD + ((tall - 1) * step - (c.ids.length - 1) * s) / 2;
    c.ids.forEach((id, j) => placed.push({ id, w: cardW, h: CARD.h, x: x + PAD, y: top + j * s }));
    if (opts.frames !== false) frames.push({ id: `f:${c.id}`, title: c.title, count: c.ids.length, x, y: 0, w: cardW + PAD * 2, h: HEAD + (tall - 1) * step + CARD.h + PAD });
  });
  return { shape: 'card', placed, frames, start: 'left' };
}

export interface Ring { id: string; title: string; side: 'left' | 'right' | 'top' | 'bottom'; ids: string[] }

/** One entity in the middle; suppliers and backers to its left, customers and holdings to its right. */
export function egoLayout(nodes: GNode[], center: string, rings: Ring[]): Layout {
  const by = new Map(nodes.map(n => [n.id, n]));
  const CW = 230, CH = 44;
  const placed: Placed[] = [{ id: center, x: -CW / 2, y: -CH / 2, w: CW, h: CH }];
  const frames: Frame[] = [];
  const pick = (side: Ring['side']) => rings.filter(r => r.side === side)
    .map(r => ({ r, list: [...new Set(r.ids)].filter(id => id !== center && by.has(id)).map(id => by.get(id)!).sort(byWeight) })).filter(x => x.list.length);
  let half = CH / 2;
  for (const side of ['left', 'right'] as const) {
    const packs = pick(side).map(({ r, list }) => pack(r.id, r.title, list, 0, 0, list.length > 16 ? 10 : 8));
    const total = packs.reduce((s, p) => s + p.frame.h, 0) + Math.max(0, packs.length - 1) * GUT;
    let y = -total / 2;
    for (const p of packs) {
      const x = side === 'left' ? -CW / 2 - 130 - p.frame.w : CW / 2 + 130;
      frames.push({ ...p.frame, x, y }); placed.push(...p.placed.map(c => ({ ...c, x: c.x + x, y: c.y + y })));
      y += p.frame.h + GUT;
    }
    half = Math.max(half, total / 2);
  }
  for (const side of ['top', 'bottom'] as const) {
    const groups = pick(side);
    const packs = groups.map(({ r, list }) => pack(r.id, r.title, list, 0, 0, Math.max(2, Math.ceil(list.length / 3))));
    const total = packs.reduce((s, p) => s + p.frame.w, 0) + Math.max(0, packs.length - 1) * GUT;
    const wide = frames.some(f => f.id && (f.x > 0 || f.x + f.w < 0));
    // tuck in close when the band fits between the side columns, otherwise clear them
    const off = !wide || total < CW + 200 ? CH / 2 + 80 : half + 56;
    let x = -total / 2;
    for (const p of packs) {
      const y = side === 'top' ? -off - p.frame.h : off;
      frames.push({ ...p.frame, x, y }); placed.push(...p.placed.map(c => ({ ...c, x: c.x + x, y: c.y + y })));
      x += p.frame.w + GUT;
    }
  }
  return { shape: 'card', placed, frames };
}

/* ---------- Graph walks ---------- */
export function hopSet(edges: GEdge[], from: string, hops: number): Set<string> {
  const adj = new Map<string, string[]>();
  edges.forEach(e => { adj.set(e.from, [...(adj.get(e.from) ?? []), e.to]); adj.set(e.to, [...(adj.get(e.to) ?? []), e.from]); });
  const seen = new Set([from]);
  let edge = [from];
  for (let i = 0; i < hops; i++) edge = edge.flatMap(id => (adj.get(id) ?? []).filter(x => !seen.has(x) && seen.add(x)));
  return seen;
}

/**
 * What lights up around one entity: its own links, and through a financing round to the other side of the deal.
 * A round is only how the money moved, so a backer reaches the company, and the company its backers. Two backers of one round stay apart.
 */
export function around(edges: GEdge[], at: string, round: (id: string) => boolean): { ids: Set<string>; links: Set<string> } {
  const own = edges.filter(e => e.from === at || e.to === at), links = new Set(own.map(e => e.id)), ids = new Set([at, ...own.flatMap(e => [e.from, e.to])]);
  for (const e of own) {
    const via = e.from === at ? e.to : e.from;
    if (!round(via)) continue;
    const raised = e.type === 'RAISED_FINANCING';
    for (const x of edges) if ((x.from === via || x.to === via) && (x.type === 'RAISED_FINANCING') !== raised) { links.add(x.id); ids.add(x.from).add(x.to); }
  }
  return { ids, links };
}

/** The same, where the whole route of each deal is known: everything on a route through this entity lights up, from end to end. Null when no route passes it. */
export function along(edges: GEdge[], at: string, trails: string[][]): { ids: Set<string>; links: Set<string> } | null {
  const mine = trails.filter(t => t.includes(at));
  if (!mine.length) return null;
  const pairs = new Set(mine.flatMap(t => t.slice(1).flatMap((b, i) => [`${t[i]}>${b}`, `${b}>${t[i]}`])));
  return { ids: new Set(mine.flat()), links: new Set(edges.filter(e => pairs.has(`${e.from}>${e.to}`)).map(e => e.id)) };
}

/** Up to `max` shortest routes between two entities. */
export function shortestPaths(edges: GEdge[], a: string, b: string, max = 8): { path: string[] }[] {
  if (a === b) return [];
  const adj = new Map<string, Set<string>>();
  const link = (x: string, y: string) => { if (!adj.has(x)) adj.set(x, new Set()); adj.get(x)!.add(y); };
  edges.forEach(e => { link(e.from, e.to); link(e.to, e.from); });
  const dist = new Map([[b, 0]]);
  let ring = [b];
  while (ring.length && !dist.has(a)) {
    const nx: string[] = [];
    ring.forEach(id => adj.get(id)?.forEach(x => { if (!dist.has(x)) { dist.set(x, dist.get(id)! + 1); nx.push(x); } }));
    ring = nx;
  }
  if (!dist.has(a)) return [];
  const out: { path: string[] }[] = [];
  const walk = (id: string, path: string[]) => {
    if (out.length >= max) return;
    if (id === b) { out.push({ path }); return; }
    adj.get(id)?.forEach(x => { if (dist.get(x) === dist.get(id)! - 1) walk(x, [...path, x]); });
  };
  walk(a, [a]);
  return out;
}
