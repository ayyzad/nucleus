'use client';
/** Every item and every link at once. Pressing an item lights up what it is linked to and lists those links beside the map. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Press, Toggle } from '@/components/controls';
import { Finder } from '@/components/Finder';
import { FlowGraph } from '@/components/graph/FlowGraph';
import { forceLayout } from '@/components/graph/layout';
import type { WholeMap } from '@/lib/explore/whole';
import type { GEdge, GNode } from '@/lib/types';
import { Ico, Leg, Tile } from './parts';

const MOST = 12, GROW = .5;

export function Whole({ dots, lines, kinds, groups, title }: WholeMap & { title: string }) {
  const router = useRouter(), [off, setOff] = useState<string[]>([]), [sel, setSel] = useState<string | null>(null), flip = (k: string) => setOff(o => (o.includes(k) ? o.filter(v => v !== k) : [...o, k]));
  // the map is packed to the shape of its frame, in steps, so a small change of the window does not move everything
  const box = useRef<HTMLDivElement>(null), [aspect, setAspect] = useState(0);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => { const { width, height } = e.contentRect; if (width && height) setAspect(a => (a && Math.abs(a - width / height) < .5 ? a : Math.max(.4, Math.round((width / height) * 4) / 4))); });
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, []);
  const all = useMemo(() => new Map(dots.map(d => [d.id, d])), [dots]), tone = useMemo(() => Object.fromEntries(kinds.map(k => [k.id, k.tone])), [kinds]);
  const g = useMemo(() => {
    const may = new Set(dots.filter(d => !off.includes(d.kind)).map(d => d.id)), kept = lines.filter(l => may.has(l.a) && may.has(l.b) && !off.includes(l.from)), on = new Set(kept.flatMap(l => [l.a, l.b]));
    const nodes = dots.filter(d => on.has(d.id)).map(d => ({ id: d.id, name: d.name, short: d.name, type: d.word, kind: d.kind, icon: d.icon, tone: tone[d.kind], ticker: null, desc: d.about, deg: d.n, focus: false, lane: '' }) as unknown as GNode);
    // read the way that says who does it: "supplies" and not "supplied by"
    const edges = kept.map((l, i) => { const turn = /\b(by|of|from)$/.test(l.say) && !/\b(by|of|from)$/.test(l.back); return { id: `l${i}`, from: turn ? l.b : l.a, to: turn ? l.a : l.b, type: 'link', verb: turn ? l.back : l.say, cat: l.from, fwd: l.when === 'plan' } as unknown as GEdge; });
    // a square with an icon in it has to be larger than a plain dot to be read
    const plan = forceLayout(nodes, edges, [], undefined, aspect || 1.6);
    return { nodes, edges, layout: { ...plan, placed: plan.placed.map(p => ({ ...p, x: p.x - p.w * GROW / 2, y: p.y - p.h * GROW / 2, w: p.w * (1 + GROW), h: p.h * (1 + GROW) })) } };
  }, [dots, lines, tone, off, aspect]);
  const cur = sel ? all.get(sel) : undefined, legs = useMemo(() => (sel ? lines.flatMap(l => (l.a === sel ? [{ g: l.from, say: l.say, to: l.b, when: l.when }] : l.b === sel ? [{ g: l.to, say: l.back, to: l.a, when: l.when }] : [])) : []), [sel, lines]);
  const pick = (id: string | null) => { if (id && all.has(id)) setOff(o => o.filter(k => k !== all.get(id)!.kind)); setSel(id); };
  return (
    <section className="x-whole net" aria-label={title}>
      <div className="x-ph"><Tile n="map" /><h1>{title}</h1><span className="x-more">{g.nodes.length.toLocaleString('en-US')} items, {g.edges.length.toLocaleString('en-US')} links</span></div>
      <div className="x-whole-b">
        <div className="x-kinds">{kinds.map(k => <Toggle key={k.id} pressed={!off.includes(k.id)} onPressedChange={() => flip(k.id)}><Ico n={k.icon} />{k.label}<span>{k.n}</span></Toggle>)}</div>
        <Finder label="Find an item" items={dots.map(d => ({ value: d.id, label: d.name, note: d.word }))} value={sel ?? ''} onChange={pick} onClear={() => pick(null)} empty="Nothing by that name here." />
      </div>
      <div className="x-whole-m">
        <div className="x-whole-c" ref={box}>{aspect > 0 && (g.nodes.length ? <FlowGraph bare nodes={g.nodes} edges={g.edges} layout={g.layout} selected={sel} onSelect={pick} onOpen={id => router.push(all.get(id)!.href)} /> : <p className="empty">Nothing here is linked. Turn a kind of item or link back on.</p>)}</div>
        {cur && (
          <aside className="x-whole-p" aria-label={cur.name}>
            <div className="x-whole-h"><Ico n={cur.icon} /><h2>{cur.name}</h2><Press aria-label="Close" onClick={() => pick(null)}><Ico n="contradicts" /></Press><p>{cur.word}{cur.ticker && <> <span className="x-tick">{cur.ticker}</span></>}, {cur.n} {cur.n === 1 ? 'link' : 'links'} in all</p>{cur.about && <p>{cur.about}</p>}</div>
            <div className="x-whole-l">
              {groups.map(k => ({ ...k, list: legs.filter(l => l.g === k.id) })).filter(k => k.list.length).map(({ id, mark, title: name, list }) => (
                <div key={id}><div className="x-whole-g"><Tile n={mark} tone={id} /><h3>{name}</h3><span>{list.length}</span></div>
                  <div className="x-legs">{list.slice(0, MOST).map((l, n) => { const o = all.get(l.to)!; return <Leg key={n} say={l.say} past={l.when === 'past'} i={{ icon: o.icon, name: o.name, href: o.href }} />; })}{list.length > MOST && <span className="x-leg"><span className="x-tie"><Link className="x-chip soft" href={cur.href}><span>{list.length - MOST} more</span></Link></span></span>}</div>
                </div>
              ))}
            </div>
            <Link className="x-whole-go" href={cur.href}>Explore<Ico n="right" /></Link>
          </aside>
        )}
      </div>
      <div className="x-whole-k net-key">{groups.map(k => <Toggle key={k.id} className={`t-${k.id}`} pressed={!off.includes(k.id)} onPressedChange={() => flip(k.id)}><i />{k.short}</Toggle>)}<span><b className="sw" />Planned</span></div>
    </section>
  );
}
