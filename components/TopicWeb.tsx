'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { hubOf, type FlowData, type Tie } from '@/lib/flow';
import { Press, Toggle } from './controls';
import { useCard } from './Card';
import { useInd } from './ctx';
import { groups, nameOf, None, TopicChips } from './FlowChain';
import { Stack } from './layout';
import { useFilters } from './store';

const LABEL: [Tie['kind'], string][] = [['supply', 'Supplies'], ['funds', 'Funds'], ['rules', 'Licenses or picks'], ['ties', 'Owns or partners'], ['rivals', 'Competes']];
const ROW = 29, HEAD = 40, MAX = 9;

/** Everyone tied to a topic: government and the early steps on the left, fuel makers to buyers on the right. */
export function TopicWeb({ d }: { d: FlowData }) {
  const { base, home } = useInd(), card = useCard();
  const { f, set } = useFilters({ topic: d.topics[0]?.id ?? '', at: '' });
  const topic = d.topics.find(t => t.id === f.topic) ?? d.topics[0];
  const who = useMemo(() => new Map(d.actors.map(a => [a.id, a])), [d]);
  const web = useMemo(() => {
    const core = new Set(topic.core), near = d.ties.filter(t => core.has(t.from) || core.has(t.to)), deg = new Map<string, number>();
    near.forEach(t => [t.from, t.to].forEach(id => deg.set(id, (deg.get(id) ?? 0) + 1)));
    let left = 0;
    const cut = Math.ceil(d.steps.length / 2) - 1;
    const sides = [[-1, ...d.steps.map((_, i) => i).filter(i => i < cut)], [...d.steps.map((_, i) => i).filter(i => i >= cut), -2]].map(steps => steps.flatMap(s => {
      const ids = d.actors.filter(a => a.step === s && deg.has(a.id)).sort((a, b) => +core.has(b.id) - +core.has(a.id) || deg.get(b.id)! - deg.get(a.id)!).map(a => a.id);
      left += Math.max(0, ids.length - MAX);
      return ids.length ? [{ step: s, name: s === -1 ? 'Government' : s === -2 ? 'Equipment and services' : d.steps[s].name, ids: ids.slice(0, MAX) }] : [];
    }));
    const tall = sides.map(gs => gs.reduce((n, g) => n + HEAD + g.ids.length * ROW, 0)), h = Math.max(360, ...tall) + 20;
    const pos = new Map<string, { x: number; y: number; side: number }>(), head = new Map<number, number>();
    sides.forEach((gs, side) => {
      let y = (h - tall[side]) / 2;
      gs.forEach(g => { head.set(g.step, y + HEAD / 2); y += HEAD; g.ids.forEach(id => { const bend = 5 * Math.sin((Math.PI * y) / h); pos.set(id, { x: side ? 68 + bend : 32 - bend, y: y + ROW / 2, side }); y += ROW; }); });
    });
    return { sides, h, pos, head, left, ties: near.filter(t => pos.has(t.from) && pos.has(t.to)) };
  }, [d, topic]);
  const sel = web.pos.has(f.at) ? f.at : hubOf(topic.core, web.ties, who)?.id ?? [...web.pos.keys()].find(id => who.get(id)!.step !== -1) ?? '';
  const lit = new Set(web.ties.filter(t => t.from === sel || t.to === sel)), near = new Set([...lit].flatMap(t => [t.from, t.to]));
  const line = (t: Tie) => {
    const a = web.pos.get(t.from)!, b = web.pos.get(t.to)!, pull = (p: typeof a) => (a.side === b.side ? (p.side ? p.x - 9 - Math.abs(a.y - b.y) / 28 : p.x + 9 + Math.abs(a.y - b.y) / 28) : 50);
    return `M${a.x} ${a.y}C${pull(a)} ${a.y} ${pull(b)} ${b.y} ${b.x} ${b.y}`;
  };
  const me = who.get(sel), x = d.about[sel], gap = Object.values(topic.missing)[0];

  return (
    <Stack>
      <TopicChips d={d} at={topic.id} set={id => set({ topic: id, at: '' })} />
      <div className="web">
        <div className="web-main">
          <h2>{topic.name}</h2>
          <div className="web-c" style={{ ['--h' as string]: `${web.h}px` }}>
            <svg className="fc-lines" viewBox={`0 0 100 ${web.h}`} preserveAspectRatio="none" aria-hidden="true">
              {[...web.ties].sort((a, b) => +lit.has(a) - +lit.has(b)).map(t => <path key={`${t.kind}${t.from}${t.to}`} d={line(t)} stroke={`var(--l-${t.kind})`} strokeWidth={lit.has(t) ? 3 : 1} opacity={lit.has(t) ? 1 : .1} strokeDasharray={t.fwd ? '5 4' : undefined} />)}
            </svg>
            {web.sides.map((gs, side) => gs.map(g => (
              <section className={`web-g ${side ? 'rhs' : 'lhs'}`} key={g.step} aria-label={g.name}><h3 style={{ ['--y' as string]: `${web.head.get(g.step)}px` }}>{g.name}</h3>
                {g.ids.map(id => { const p = web.pos.get(id)!, a = who.get(id)!; return <Toggle key={id} className={`web-n${near.has(id) ? ' lit' : id === sel ? '' : ' off'}`} style={{ ['--x' as string]: `${p.x}%`, ['--y' as string]: `${p.y}px` }} pressed={id === sel} onPressedChange={() => set({ at: id })}><span>{a.name} {a.ticker && <span className="tick">{a.ticker}</span>}</span></Toggle>; })}
              </section>)))}
          </div>
          <div className="key">{LABEL.map(([k, l]) => <span key={k}><i className="ln" style={{ ['--c' as string]: `var(--l-${k})` }} />{l}</span>)}<span><i className="ln dash" />Planned or conditional</span>{web.left > 0 && <span>{web.left} with fewer links are not drawn.</span>}</div>
        </div>
        {me && <aside className="web-side" aria-live="polite">
          <span className="xs muted">Selected</span><h2>{me.name} {me.ticker && <span className="tick">{me.ticker}</span>}</h2><p>{x.desc}</p>
          <dl>
            {groups(d, sel).map(g => <div key={g.label}><dt>{g.label}</dt><dd>{!g.ids.length && <None d={d} id={sel} label={g.label} />}{g.ids.map((o, i) => <span key={o}>{i > 0 && ', '}{web.pos.has(o) ? <Press onClick={() => set({ at: o })}>{nameOf(d, sel, o)}</Press> : <Press onClick={() => card.open(o)}>{nameOf(d, sel, o)}</Press>}{g.fwd.has(o) && <span className="muted"> (planned)</span>}{g.lead?.has(o) && <span className="muted"> (led)</span>}</span>)}</dd></div>)}
            {x.next && <div><dt>Next date</dt><dd>{x.next.date}</dd><span className="xs muted">{x.next.label}</span></div>}
            {gap && <div><dt>Still unanswered in this topic</dt><dd><Link className="link" href={`${base}/research#${gap.id}`}>{gap.topic}</Link></dd></div>}
          </dl>
          <Link className="btn" href={`${base}/entities/${sel}`}>Open {me.name}</Link>
        </aside>}
      </div>
      <p className="muted small">Select a name to light up its links. <Link className="link" href={`${home}?topic=${topic.id}`}>See {topic.name} step by step</Link> or <Link className="link" href={`${base}/topics/${topic.id}`}>read about it</Link>.</p>
    </Stack>
  );
}
