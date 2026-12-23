'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { drawChain, hubOf, throughCustomers, trace, type FlowData, type Tie } from '@/lib/flow';
import { Button, Choose, Pick, Press, Tip, Toggle } from './controls';
import { useCard } from './Card';
import { useInd } from './ctx';
import { Stack } from './layout';
import { useFilters } from './store';
import { Icon } from './ui';

export const FindButton = () => <Press className="find find-lg" onClick={() => window.dispatchEvent(new Event('nucleus:find'))}><Icon name="search" />Find a company, plant or person<kbd>/</kbd></Press>;

export function TopicChips({ d, at, set, all }: { d: FlowData; at: string; set: (id: string) => void; all?: boolean }) {
  const { base } = useInd(), more = d.topics.slice(d.featured), extra = more.some(t => t.id === at);
  return (
    <div className="chips">
      <Choose className="chip-set" label="Topic" value={extra ? null : at} onChange={set} options={[...(all ? [['all', 'Everything'] as const] : []), ...d.topics.slice(0, d.featured).map(t => [t.id, t.name] as const)]} />
      {more.length > 0 && <Pick label="More topics" value={extra ? at : ''} onChange={v => v && set(v)} options={more.map(t => [t.id, t.name])} />}
      <Link className="link small" href={`${base}/topics`}>About each topic</Link>
    </div>
  );
}

const ROW = 38, TOP = 74;

/** Where a player's supply line stops, by player. Those named at every step are listed without a stop. */
export type Stops = Record<string, { name: string; why: string | null }[]>;

export function FlowChain({ d, stops }: { d: FlowData; stops: Stops }) {
  const { base } = useInd();
  const { f, set } = useFilters({ topic: d.topics[0]?.id ?? 'all', at: '' });
  const topic = d.topics.find(t => t.id === f.topic) ?? null;
  const who = useMemo(() => new Map(d.actors.map(a => [a.id, a])), [d]);
  const g = useMemo(() => drawChain(d, topic?.core ?? null), [d, topic]);
  const hub = useMemo(() => hubOf(topic?.core ?? d.actors.map(a => a.id), g.ties, who), [d, topic, g, who]);
  const drawn = new Set(g.cols.flatMap(c => c.shown));
  const sel = f.at && drawn.has(f.at) ? who.get(f.at)! : null;
  // with nothing picked, the player that supplies the most others is lit
  const lit = useMemo(() => (sel ? trace(g.ties, sel.id, id => who.get(id)!.step) : new Set(hub ? g.ties.filter(t => t.kind === 'supply' && t.from === hub.id) : [])), [sel, hub, g, who]);
  const near = new Set([...lit].flatMap(t => [t.from, t.to]));
  // its own deals stand out from those one step or more further along
  const own = (t: Tie) => !sel || t.from === sel.id || t.to === sel.id, close = new Set([...lit].filter(own).flatMap(t => [t.from, t.to])), weight = (t: Tie) => (lit.has(t) ? (own(t) ? 2 : 1) : 0);

  const h = TOP + Math.max(8, ...g.cols.map(c => c.shown.length)) * ROW + 32, n = d.steps.length;
  const y = new Map<string, number>();
  g.cols.forEach(c => { const gap = Math.min(62, (h - TOP - 32) / Math.max(1, c.shown.length)), top = TOP + (h - TOP - 32 - gap * c.shown.length) / 2; c.shown.forEach((id, i) => y.set(id, top + gap * (i + .5))); });
  const line = (t: Tie) => {
    const [a, b] = who.get(t.from)!.step < who.get(t.to)!.step ? [t.from, t.to] : [t.to, t.from];
    const at = who.get(a)!.step;
    // two at the same step are joined by a loop on the left of their column
    if (at === who.get(b)!.step) return `M${at + .12} ${y.get(a)}C${at + .01} ${y.get(a)} ${at + .01} ${y.get(b)} ${at + .12} ${y.get(b)}`;
    const x1 = at + .88, x2 = who.get(b)!.step + .12, mid = (x1 + x2) / 2;
    return `M${x1} ${y.get(a)}C${mid} ${y.get(a)} ${mid} ${y.get(b)} ${x2} ${y.get(b)}`;
  };
  /** The middle of the tallest stretch of an empty column that no line runs through, so its note never sits on one. */
  const clear = (i: number) => {
    const at = [TOP, h - 16];
    for (const t of g.ties) {
      const [a, b] = who.get(t.from)!.step < who.get(t.to)!.step ? [t.from, t.to] : [t.to, t.from], x1 = who.get(a)!.step + .88, x2 = who.get(b)!.step + .12, mid = (x1 + x2) / 2;
      for (let k = 0; k <= 40; k++) { const s = k / 40, r = 1 - s, x = r ** 3 * x1 + 3 * r * s * mid + s ** 3 * x2; if (x >= i && x <= i + 1) at.push(y.get(a)! + (y.get(b)! - y.get(a)!) * s * s * (3 - 2 * s)); }
    }
    at.sort((p, q) => p - q);
    let best = 1;
    at.forEach((v, k) => { if (k && v - at[k - 1] > at[best] - at[best - 1]) best = k; });
    return (at[best] + at[best - 1]) / 2;
  };
  /** Four colours along the chain, whatever its length, so neighbours in it read as one stretch. */
  const hue = (i: number) => `var(--f-${1 + Math.floor(i * 4 / n)})`;
  const pick = (id: string) => set({ at: id === f.at ? '' : id });

  return (
    <Stack>
      <TopicChips d={d} at={topic?.id ?? 'all'} set={id => set({ topic: id, at: '' })} all />
      <div className={`fc${sel ? ' picked' : ''}`} style={{ ['--n' as string]: n, ['--h' as string]: `${h}px` }}>
        <svg className="fc-lines" viewBox={`0 0 ${n} ${h}`} preserveAspectRatio="none" aria-hidden="true">
          {[...g.ties].sort((a, b) => weight(a) - weight(b)).map(t => <path key={`${t.kind}${t.from}${t.to}`} d={line(t)} stroke={t.kind === 'supply' ? hue(who.get(t.from)!.step) : 'var(--c-other)'} strokeWidth={[sel ? 1 : 1.4, 1.75, 3][weight(t)]} opacity={[sel ? .07 : .6, .6, 1][weight(t)]} strokeDasharray={t.fwd ? '5 4' : undefined} />)}
        </svg>
        {d.steps.map((s, i) => {
          const c = g.cols[i], also = topic?.core.filter(id => who.get(id)!.steps.includes(i)) ?? [], inTopic = topic ? also.length : s.total, gap = topic?.missing[i];
          return (
            <section className={`fc-col${c.shown.length ? '' : ' none-here'}`} key={s.id} aria-label={s.name} style={{ ['--c' as string]: hue(i) }}>
              <h3><span className="num">{i + 1}</span>{s.name}</h3>
              <p>{topic ? <><b className="num">{inTopic}</b> of {s.total} in this topic</> : <><b className="num">{s.total}</b> players</>}</p>
              {c.shown.map(id => {
                const a = who.get(id)!, on = sel?.id === id;
                return <Tip as={Toggle} key={id} className={`fc-n${g.core.has(id) ? ' in' : ''}${!sel && hub?.id === id ? ' hub' : ''}${near.has(id) ? (close.has(id) ? ' lit' : ' lit far') : sel && !on ? ' off' : ''}`} style={{ ['--y' as string]: `${y.get(id)}px` }} pressed={on} text={a.name} onPressedChange={() => pick(id)}>{a.name}</Tip>;
              })}
              {!c.shown.length && <div className="fc-gap" style={{ ['--y' as string]: `${clear(i)}px` }}>{gap ? <><b>Missing link</b><span>{also.length ? <>No {topic!.name} supplier is named here. {also.map(id => who.get(id)!.name).join(', ')} also {also.length > 1 ? 'work' : 'works'} at this step.</> : <>Nobody at this step is tied to {topic!.name} in the sources.</>}</span><Link className="link" href={`${base}/research#${gap.id}`}>{gap.topic}</Link></> : <span>{also.length ? <>{also.map(id => who.get(id)!.name).join(', ')} also {also.length > 1 ? 'work' : 'works'} at this step, but {also.length > 1 ? 'are' : 'is'} drawn at another one.</> : 'Nobody at this step is in this topic.'}</span>}</div>}
              {c.more > 0 && <Link className="fc-more" href={`${base}/supply-chain`}>and {c.more} more</Link>}
            </section>
          );
        })}
      </div>
      <div className="strip" aria-live="polite">{sel ? <Picked d={d} stops={stops[sel.id]} id={sel.id} pick={id => set({ at: id })} drawn={drawn} close={() => set({ at: '' })} /> : topic ? <>
        <div className="about">Topic<h2>{topic.name}</h2>{topic.blurb}</div>
        {topic.facts.map(x => <div key={x.label}>{x.label}<b>{x.main} {x.ticker && <span className="tick">{x.ticker}</span>}</b>{x.sub}</div>)}
        <div className="go"><Link className="btn" href={`${base}/topic-web?topic=${topic.id}`}>Open the topic web</Link></div>
      </> : <><div className="about">The whole supply chain<h2>{d.actors.filter(a => a.step >= 0).length} players</h2>Select a name to trace who it buys from and sells to.</div>{hub && <div>Most supply deals<b>{hub.name} {hub.ticker && <span className="tick">{hub.ticker}</span>}</b>The lit lines are its customers.</div>}<div className="go"><Link className="btn" href={`${base}/supply-chain`}>Everyone, step by step</Link></div></>}</div>
      <div className="key">
        <span>{[1, 2, 3, 4].map(i => <i key={i} className="ln bit" style={{ ['--c' as string]: `var(--f-${i})` }} />)}Supplies or sells to, in the colour of the step it comes from</span><span><i className="ln" style={{ ['--c' as string]: 'var(--c-other)' }} />Owns or partners</span><span><i className="ln dash" />Planned or conditional</span>
        {sel && <><span><i className="ln" style={{ ['--c' as string]: 'var(--text)' }} />Thick: deals with {sel.name} itself</span><span><i className="ln thin" style={{ ['--c' as string]: 'var(--text)' }} />Thin: further along the chain</span></>}
        {topic && <><span><i className="sq" style={{ ['--c' as string]: 'var(--line-strong)' }} />In this topic</span><span><i className="sq open" />Deals with someone who is</span></>}
        <span>A player that works at two steps is drawn once and counted at both. A line that passes behind a name is not a deal with it.</span>
      </div>
    </Stack>
  );
}

/** What one player is tied to, by kind. */
export interface Group { label: string; ids: string[]; fwd: Set<string>; lead?: Set<string>; none?: boolean }
export const nameOf = (d: FlowData, of: string, id: string) => d.about[of].backers.find(b => b.id === id)?.name ?? d.actors.find(a => a.id === id)!.name;
export function groups(d: FlowData, id: string): Group[] {
  const money = d.about[id].backers, investors: Group = { label: 'Investors and lenders', ids: money.map(b => b.id), fwd: new Set(), lead: new Set(money.filter(b => b.lead).map(b => b.id)) };
  // whoever is already listed as an investor is not listed twice
  const gov = (t: Tie) => (t.kind === 'funds' && t.to === id && !investors.ids.includes(t.from) ? t.from : null);
  const by = (label: string, want: (t: Tie) => string | null) => { const hit = d.ties.flatMap(t => { const o = want(t); return o ? [{ o, fwd: t.fwd }] : []; }); return { label, ids: [...new Set(hit.map(x => x.o))], fwd: new Set(hit.filter(x => x.fwd).map(x => x.o)) }; };
  const one = (k: Tie['kind'], side: 'from' | 'to') => (t: Tie) => (t.kind === k && t[side] === id ? t[side === 'from' ? 'to' : 'from'] : null);
  const either = (k: Tie['kind']) => (t: Tie) => (t.kind === k ? (t.from === id ? t.to : t.to === id ? t.from : null) : null);
  const step = (x: string) => d.actors.find(a => a.id === x)!.step, me = step(id), via = new Set(throughCustomers(d.ties, id, step)), made = new Set(throughCustomers(d.ties, id, step, 'after'));
  // a gap in the supply line is said out loud; miners buy from nobody here and buyers sell to nobody
  const line = [{ ...by('Supplied by', t => (step(t.from) !== -2 ? one('supply', 'to')(t) : null)), none: me > 0 && !via.size }, by('Equipment and services from', t => (step(t.from) === -2 ? one('supply', 'to')(t) : null)), by('Its customers buy uranium from', t => (via.has(t) ? t.from : null)), { ...by('Supplies or sells to', one('supply', 'from')), none: me >= 0 && me < d.steps.length - 1 }, by('Its customers’ fuel is made by', t => (made.has(t) ? t.from : null))];
  return [...line, investors, by(d.actors.some(a => a.step >= 0 && d.ties.some(t => gov(t) === a.id)) ? 'Also funded by' : 'Government money', gov), by('Funds', one('funds', 'from')), by('Licensed or picked by', one('rules', 'to')), by('Licenses or picks', one('rules', 'from')), by('Owns or partners', either('ties')), by('Named rivals', either('rivals'))].filter((x: Group) => x.ids.length || x.none);
}

/** Says that nothing is on file, whether anyone has looked, and links the open question when there is one. */
export function None({ d, id, label }: { d: FlowData; id: string; label: string }) {
  const { base } = useInd(), ask = label === 'Supplied by' ? d.about[id].ask : null, sought = d.about[id].sought[label === 'Supplied by' ? 'suppliers' : 'customers'];
  return <>{sought ? <Tip className="none say" text={sought}>Searched, nothing public</Tip> : <span className="none say">Not checked yet</span>}{ask && <Link className="link" href={`${base}/research#${ask.id}`}>Open question: {ask.topic}</Link>}</>;
}

function Picked({ d, stops, id, pick, drawn, close }: { d: FlowData; stops?: Stops[string]; id: string; pick: (id: string) => void; drawn: Set<string>; close: () => void }) {
  const { base } = useInd(), card = useCard(), who = new Map(d.actors.map(a => [a.id, a])), me = who.get(id)!, x = d.about[id];
  return <>
    <div className="about">Tracing<h2>{me.name} {me.ticker && <span className="tick">{me.ticker}</span>}</h2>{x.desc}</div>
    {groups(d, id).map(g => <div key={g.label}>{g.label}{!g.ids.length && <None d={d} id={id} label={g.label} />}{g.ids.slice(0, 5).map(o => <b key={o}>{drawn.has(o) ? <Press className="linkish" onClick={() => pick(o)}>{nameOf(d, id, o)}</Press> : <Press className="linkish" onClick={() => card.open(o)}>{nameOf(d, id, o)}</Press>}{g.fwd.has(o) && <span className="muted"> (planned)</span>}{g.lead?.has(o) && <span className="muted"> (led)</span>}</b>)}{g.label === 'Supplied by' && g.ids.length > 0 && x.ask && <Link className="link" href={`${base}/research#${x.ask.id}`}>Open question: {x.ask.topic}</Link>}{g.ids.length > 5 && <Link className="link" href={`${base}/entities/${id}`}>and {g.ids.length - 5} more</Link>}</div>)}
    {stops && <div>Supply line{stops.length ? stops.slice(0, 2).map(s => <span key={s.name} style={{ display: 'block' }}><b>Stops at {s.name}</b>{s.why ?? 'Not checked yet'}</span>) : <b>Named at every step</b>}</div>}
    {x.next && <div>Next date<b>{x.next.date}</b>{x.next.label}</div>}
    <div className="go"><Link className="btn" href={`${base}/entities/${id}`}>Open {me.name}</Link><Button kind="ghost" onClick={close}>Clear</Button></div>
  </>;
}
