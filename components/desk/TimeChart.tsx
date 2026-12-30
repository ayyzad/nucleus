'use client';
/** Numbers over time. Lines for money and for several series, columns for counts. The numbers behind it open below as a table. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { amount, fmtDate, money } from '@/lib/format';
import type { Chart } from '@/lib/desk/types';
import { Reveal } from '../controls';
import { HeadRow, Row, Table } from '../Table';

const L = 56, R = 14, T = 12, B = 26;
/** Round steps for the axis: 1, 2 or 5 times a power of ten. */
const steps = (top: number) => { const raw = top / 4, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw)!; return Array.from({ length: Math.ceil(top / s) + 1 }, (_, i) => i * s); };
const short = (v: number, unit: string) => (unit === 'usd' ? money(v) : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v));

export function TimeChart({ chart: c, height = 240, table = true }: { chart: Chart; height?: number; table?: boolean }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(640), [at, setAt] = useState<number | null>(null);
  useEffect(() => { const o = new ResizeObserver(([x]) => setW(Math.max(260, Math.round(x.contentRect.width)))); o.observe(box.current!); return () => o.disconnect(); }, []);
  const { days, rows, ticks } = useMemo(() => {
    const days = [...new Set(c.series.flatMap(s => s.points.map(p => p[0])))].sort(), rows = c.series.map(s => { const v = new Map(s.points); return days.map(d => v.get(d) ?? null); });
    return { days, rows, ticks: steps(Math.max(1, ...rows.flat().map(v => v ?? 0))) };
  }, [c]);
  const when = (d: string) => fmtDate(d, c.every), top = ticks.at(-1)!, n = days.length, bars = c.series.length === 1 && c.unit !== 'usd';
  const inW = w - L - R, inH = height - T - B, x = (i: number) => L + (bars ? ((i + .5) / n) * inW : n === 1 ? inW / 2 : (i / (n - 1)) * inW), y = (v: number) => T + inH - (v / top) * inH;
  const line = (r: (number | null)[], to = r.length) => r.slice(0, to).map((v, i) => (v === null ? '' : `${i && r[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join('');
  // a label for each year, or for every few days, as many as fit
  const named = days.flatMap((d, i) => (c.every === 'month' ? (d.slice(5, 7) === '01' ? [[i, d.slice(0, 4)] as const] : []) : [[i, c.every === 'year' ? d.slice(0, 4) : fmtDate(d).replace(/ \d{4}$/, '')] as const])), skip = Math.ceil(named.length / Math.max(1, Math.floor(inW / 64))), labels = named.filter((_, i) => i % skip === 0);
  const nearest = (px: number) => Math.max(0, Math.min(n - 1, bars ? Math.floor(((px - L) / inW) * n) : Math.round(((px - L) / inW) * (n - 1))));
  const key = (e: KeyboardEvent) => { const d = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key]; if (d) { e.preventDefault(); setAt(Math.max(0, Math.min(n - 1, (at ?? (d > 0 ? -1 : n)) + d))); } else if (e.key === 'Escape') setAt(null); };
  const wide = n ? Math.max(1, Math.min(28, (inW / n) - 2)) : 1, last = c.partial ? n - 1 : n;
  return (
    <div className="time">
      {c.series.length > 1 && <div className="key">{c.series.map((s, i) => <span key={s.name}><i className="ln" style={{ ['--c' as string]: `var(--s-${i + 1})` }} />{s.name}</span>)}</div>}
      <div ref={box} className="time-at" style={{ height }}>
        <svg width={w} height={height} role="img" tabIndex={0} aria-label={`${c.title}, ${n ? `${when(days[0])} to ${when(days[n - 1])}` : 'no data'}. Use the arrow keys to read each value.`} onKeyDown={key} onBlur={() => setAt(null)} onPointerMove={e => setAt(nearest(e.nativeEvent.offsetX))} onPointerLeave={() => setAt(null)}>
          {ticks.map(t => <g key={t}><line x1={L} x2={w - R} y1={y(t)} y2={y(t)} className={t ? 'rule' : 'rule base'} /><text x={L - 8} y={y(t) + 4} textAnchor="end">{short(t, c.unit)}</text></g>)}
          {labels.map(([i, l]) => <text key={i} x={x(i)} y={height - 8} textAnchor={!bars && i === 0 ? 'start' : 'middle'}>{l}</text>)}
          {at !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={T + inH} className="cross" />}
          {bars ? rows[0].map((v, i) => v !== null && v > 0 && <rect key={i} x={x(i) - wide / 2} width={wide} y={y(v)} height={Math.max(1, T + inH - y(v))} className={i >= last ? 'col-t part' : 'col-t'} opacity={at === null || at === i ? 1 : .55} />)
            : rows.map((r, s) => <g key={s} style={{ ['--c' as string]: `var(--s-${s + 1})` }}><path d={line(r, last)} className="run" />{last < n && n > 1 && r[n - 1] !== null && r[n - 2] !== null && <path d={`M${x(n - 2)},${y(r[n - 2]!)}L${x(n - 1)},${y(r[n - 1]!)}`} className="run part" />}{at !== null && r[at] !== null && <circle cx={x(at)} cy={y(r[at]!)} r="4.5" />}</g>)}
        </svg>
        {at !== null && <div className="tip time-tip" style={x(at) > w / 2 ? { right: w - x(at) + 10 } : { left: x(at) + 10 }}><b>{when(days[at])}{c.partial && at === n - 1 && ', so far'}</b>{rows.map((r, s) => <span key={s} className="num">{rows.length > 1 && `${c.series[s].name}: `}{amount(r[at], c.unit)}</span>)}</div>}
      </div>
      {table && <Reveal lazy head="The numbers"><Table scroll><thead><HeadRow><th>{c.every === 'day' ? 'Day' : c.every === 'month' ? 'Month' : 'Year'}</th>{c.series.map(s => <th key={s.name} className="r">{s.name}</th>)}</HeadRow></thead><tbody>{days.map((d, i) => ({ d, i })).reverse().map(({ d, i }) => <Row key={d}><td className="num nowrap">{when(d)}{c.partial && i === n - 1 && ', so far'}</td>{rows.map((r, s) => <td key={s} className="r num">{amount(r[i], c.unit)}</td>)}</Row>)}</tbody></Table></Reveal>}
    </div>
  );
}
