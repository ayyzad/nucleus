'use client';
/** An item in the middle and everything linked to it around it, always as high as the window. A box that finds no room for all its rows shows fewer, and its heading leads to the rest. */
import Link from 'next/link';
import { useSyncExternalStore, type CSSProperties } from 'react';
import { EDGE, fit, GAP, HEAD, KIND, split, tall, type Box } from '@/lib/explore/fit';
import type { IconName } from '@/lib/explore/icons';
import type { Group } from '@/lib/explore/model';
import { cx, Head, Ico, Leg, Line } from './parts';

export interface Center { icon: IconName; word: string; right: string; name: string; about?: string }

const W = 1176, BOX = 320, X = [24, 428, 832], WIRE = 28;
/** How many rows a box shows where the page scrolls anyway, and the least and most height of a map. */
const STACKED = 4, LEAST = 520, MOST = 1400;
const pc = (x: number) => `${(x / W) * 100}%`;

/** The window without the bar on top and the room around the grid. Nothing where the boxes stand below each other. */
const watch = (f: () => void) => { window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); };
const roomNow = () => (window.innerWidth <= 1180 ? 0 : window.innerHeight - 72 - 48 - 2);
/** A laptop, until the browser says otherwise. */
const ROOM = 678;

export function MapView({ center, boxes, above, below, second }: { center: Center; boxes: Box[]; above?: Box; below?: Box; /** A second row of themes takes some of the height. */ second?: boolean }) {
  const all = useSyncExternalStore(watch, roomNow, () => ROOM), room = all && all - (second ? 40 : 0), sides = split(boxes);
  const nameLines = Math.ceil(center.name.length / 24), aboutLines = center.about ? Math.min(4, Math.ceil(center.about.length / 38)) : 0, mid = KIND + 36 + nameLines * 30 + (aboutLines ? 6 + aboutLines * 20 : 0) + 2;
  const wings = [above, below].filter(b => !!b), least = Math.max(...sides.map(c => c.reduce((n, b) => n + tall(b, 0), 0) + GAP * Math.max(0, c.length - 1)), mid + (wings.length ? 2 * (WIRE + tall(wings[0], 0)) : 0)) + 2 * EDGE;
  const H = Math.max(Math.min(room || LEAST, MOST), LEAST, least), cy = H / 2, inner = H - 2 * EDGE, wing = (inner - mid) / 2 - WIRE;
  const rows = (b: Box, n: number) => (room ? n : Math.min(b.rows.length, STACKED));
  const placed = sides.flatMap((col, c) => { const n = fit(col, inner), sum = col.reduce((s, b, k) => s + tall(b, n[k]), 0), gap = col.length > 1 ? Math.min(56, (inner - sum) / (col.length - 1)) : 0; let y = (H - sum - gap * (col.length - 1)) / 2; return col.map((b, k) => { const at = { b, x: X[c * 2], y: Math.round(y), h: tall(b, n[k]), n: rows(b, n[k]), right: c === 1 }; y += at.h + gap; return at; }); });
  const lone = (b: Box | undefined, up: boolean) => { if (!b) return undefined; const [n] = fit([b], wing), h = tall(b, n); return { b, x: X[1], y: up ? EDGE : H - EDGE - h, h, n: rows(b, n), right: false }; };
  const over = lone(above, true), under = lone(below, false), nodes = [...placed, ...[over, under].filter(p => !!p)];
  const curve = (p: (typeof placed)[number]) => { const from = p.right ? p.x : p.x + BOX, end = p.right ? X[1] + BOX : X[1], y = p.y + HEAD / 2 + 1, half = (from + end) / 2; return `M${from} ${y}C${half} ${y} ${half} ${cy} ${end} ${cy}`; };
  const dot = (x: number, y: number, tone: Group, k: string) => <span key={k} className={`x-dot t-${tone}`} style={{ left: pc(x), top: y }} />;
  return (
    <div className="x-map" style={{ '--h': `${H}px` } as CSSProperties}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {placed.map(p => <path key={p.b.id} className={`t-${p.b.tone}`} d={curve(p)} />)}
        {over && <path className={`t-${over.b.tone}`} d={`M${W / 2} ${over.y + over.h}V${cy - mid / 2}`} />}{under && <path className={`t-${under.b.tone}`} d={`M${W / 2} ${under.y}V${cy + mid / 2}`} />}
      </svg>
      <div className="x-node center" style={at(X[1], cy, mid)}><div className="x-kind"><Ico n={center.icon} /><span>{center.word}</span><span className="x-side">{center.right}</span></div><h1>{center.name}</h1>{center.about && <p style={{ WebkitLineClamp: aboutLines }}>{center.about}</p>}</div>
      {nodes.map(p => <section key={p.b.id} className="x-node" style={at(p.x, p.y, p.h)}><Head mark={p.b.mark} tone={p.b.tone} title={p.b.title} right={p.b.n > p.n ? `All ${p.b.n.toLocaleString('en-US')}` : p.b.n} href={p.b.n > p.n ? p.b.href : undefined} />
        {p.n > 0 && <ul className={cx(p.b.rows[0].leg ? 'x-cards' : 'x-lines')}>{p.b.rows.slice(0, p.n).map(r => r.leg ? <li key={r.href + r.name} className="x-card"><Ico n={r.icon} /><Link className="x-n" href={r.href} prefetch={false}>{r.name}</Link><Leg say={r.leg.say} i={{ icon: r.leg.i.icon, name: r.leg.i.name }} past={r.leg.past}>{r.leg.more > 0 && <span className="x-chip soft count">+{r.leg.more}</span>}</Leg></li> : <Line key={r.href + r.name} icon={r.icon} name={r.name} href={r.href} right={r.right} />)}</ul>}
      </section>)}
      {placed.map(p => dot(p.right ? p.x : p.x + BOX, p.y + HEAD / 2 + 1, p.b.tone, p.b.id))}{over && dot(W / 2, over.y + over.h, over.b.tone, 'above')}{under && dot(W / 2, under.y, under.b.tone, 'below')}
    </div>
  );
}
const at = (x: number, y: number, h: number): CSSProperties => ({ '--x': pc(x), '--w': pc(BOX), '--y': `${y}px`, '--bh': `${h}px` } as CSSProperties);
