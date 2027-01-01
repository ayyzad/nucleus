'use client';
import { memo } from 'react';
import { BaseEdge, EdgeLabelRenderer, getBezierPath, Handle, Position, useInternalNode, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react';
import { relHuman } from '@/lib/format';
import { KIND_ICON, KIND_TONE } from '@/lib/kinds';
import type { GEdge, GNode } from '@/lib/types';
import { Press } from '../controls';
import { Ico } from '../explore/parts';
import { FocusMark, KindMark } from '../ui';

export type CardNode = Node<{ n: GNode }, 'card'>;
export type DotNode = Node<{ n: GNode }, 'dot'>;
export type FrameNode = Node<{ title: string; count: number; left?: number; open?: () => void }, 'frame'>;
export type FlowNode = CardNode | DotNode | FrameNode;
export type FlowEdge = Edge<{ e: GEdge; shape: 'card' | 'dot'; label: boolean; bend: number }, 'link'>;

const hidden = { opacity: 0, width: 1, height: 1, minWidth: 0, minHeight: 0, border: 0, pointerEvents: 'none' } as const;
const Ports = () => <><Handle type="target" position={Position.Left} style={hidden} isConnectable={false} /><Handle type="source" position={Position.Right} style={hidden} isConnectable={false} /></>;

const Card = memo(function Card({ data: { n } }: NodeProps<CardNode>) {
  return (
    <>
      <div className={`card-n${n.focus ? ' focus' : ''}${n.type === 'stage' ? ' blank' : ''}`}>
        {n.type !== 'stage' && <KindMark kind={n.kind} />}<span className="nm">{n.short}</span>
        {n.ticker && <span className="tick">{n.ticker}</span>}{n.focus && <FocusMark />}
      </div>
      <Ports />
    </>
  );
});

const Dot = memo(function Dot({ data: { n } }: NodeProps<DotNode>) {
  return (
    <>
      <div className={`dot-n${n.focus ? ' focus' : ''}`}>
        {n.icon ? <span className={`x-spot t-${n.tone}`}><Ico n={n.icon} /></span> : <span className={`x-spot t-${KIND_TONE[n.kind]}`}><Ico n={KIND_ICON[n.kind]} /></span>}<span className="lb">{n.short}{n.ticker && <> <span className="tick">{n.ticker}</span></>}</span>
      </div>
      <Ports />
    </>
  );
});

const FrameBox = memo(function FrameBox({ data }: NodeProps<FrameNode>) {
  return <div className="frame"><div><span>{data.title}</span>{!data.left && <i>{data.count}</i>}{!!data.left && (data.open ? <Press className="frame-more nodrag nopan" aria-label={`All ${data.count} in ${data.title}`} onClick={data.open}>+{data.left}</Press> : <span className="frame-more">+{data.left}</span>)}</div></div>;
});

export const nodeTypes = { card: Card, dot: Dot, frame: FrameBox };

interface Box { x: number; y: number; w: number; h: number }
/** Where the line between two box centres leaves the first box. */
function rim(a: Box, b: Box, round: boolean, pad: number) {
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2, dx = b.x + b.w / 2 - ax, dy = b.y + b.h / 2 - ay;
  const len = Math.hypot(dx, dy) || 1;
  const t = round ? (a.w / 2 + pad) / len : Math.min((a.w / 2 + pad) / (Math.abs(dx) || 1e-6), (a.h / 2 + pad) / (Math.abs(dy) || 1e-6));
  return { x: ax + dx * t, y: ay + dy * t };
}

function route(a: Box, b: Box, shape: 'card' | 'dot', bend: number): [string, number, number] {
  if (shape === 'dot') {
    const p = rim(a, b, true, 2), q = rim(b, a, true, 5);
    const k = .08 + bend * .13, mx = (p.x + q.x) / 2 - (q.y - p.y) * k, my = (p.y + q.y) / 2 + (q.x - p.x) * k;
    return [`M${p.x},${p.y}Q${mx},${my} ${q.x},${q.y}`, (p.x + 2 * mx + q.x) / 4, (p.y + 2 * my + q.y) / 4];
  }
  const ar = a.x + a.w, br = b.x + b.w, ay = a.y + a.h / 2 + bend * 5, by = b.y + b.h / 2 + bend * 5;
  let s: [number, number, Position, number, number, Position];
  if (b.x > ar + 12) s = [ar, ay, Position.Right, b.x - 4, by, Position.Left];
  else if (a.x > br + 12) s = [a.x, ay, Position.Left, br + 4, by, Position.Right];
  else if (Math.abs(a.x - b.x) < 8 && Math.abs(ay - by) < 420) {
    // same column: loop out past the right edge
    const out = Math.max(ar, br) + 22 + Math.min(60, Math.abs(by - ay) * .14) + bend * 8;
    return [`M${ar},${ay}C${out},${ay} ${out},${by} ${br + 4},${by}`, out - 8, (ay + by) / 2];
  } else if (b.y > a.y) s = [a.x + a.w / 2, a.y + a.h, Position.Bottom, b.x + b.w / 2, b.y - 4, Position.Top];
  else s = [a.x + a.w / 2, a.y, Position.Top, b.x + b.w / 2, b.y + b.h + 4, Position.Bottom];
  const [d, lx, ly] = getBezierPath({ sourceX: s[0], sourceY: s[1], sourcePosition: s[2], targetX: s[3], targetY: s[4], targetPosition: s[5], curvature: .3 });
  // a line that crosses other columns wears its label just before the far end, not on top of what it passes
  if (Math.abs(s[3] - s[0]) > 300 && s[2] !== s[5] && (s[2] === Position.Left || s[2] === Position.Right)) {
    const mid = (s[0] + s[3]) / 2, at = (p0: number, p1: number, p2: number, p3: number, k: number) => (1 - k) ** 3 * p0 + 3 * (1 - k) ** 2 * k * p1 + 3 * (1 - k) * k * k * p2 + k ** 3 * p3;
    const x = (k: number) => at(s[0], mid, mid, s[3], k), stop = s[3] - Math.sign(s[3] - s[0]) * 66;
    let lo = 0, hi = 1;
    for (let i = 0; i < 14; i++) { const k = (lo + hi) / 2; if ((x(k) - stop) * Math.sign(s[3] - s[0]) < 0) lo = k; else hi = k; }
    return [d, x(lo), at(s[1], s[1], s[4], s[4], lo)];
  }
  return [d, lx, ly];
}

const Link = memo(function Link({ source, target, data }: EdgeProps<FlowEdge>) {
  const a = useInternalNode(source), b = useInternalNode(target);
  if (!a || !b || !data) return null;
  const box = (n: NonNullable<typeof a>): Box => ({ ...n.internals.positionAbsolute, w: n.measured.width ?? n.width ?? 0, h: n.measured.height ?? n.height ?? 0 });
  const [d, lx, ly] = route(box(a), box(b), data.shape, data.bend);
  const { e } = data;
  return (
    <>
      <BaseEdge path={d} className={`e${e.fwd ? ' fwd' : ''}`} style={{ stroke: `var(--c-${e.cat})` }} markerEnd={`url(#ar-${e.cat})`} interactionWidth={14} />
      {data.label && <EdgeLabelRenderer><div className="e-l" style={{ transform: `translate(-50%,-50%) translate(${lx}px,${ly}px)` }}>{e.say ?? e.verb ?? relHuman(e.type)}</div></EdgeLabelRenderer>}
    </>
  );
});
export const edgeTypes = { link: Link };
