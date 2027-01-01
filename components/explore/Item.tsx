/** One item in Explore: what it is, how much is linked to it, and then every group of links as a panel of its own. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { IconName, MarkName } from '@/lib/explore/icons';
import { maker, FACTS, GROUPS, linkCount, linksOf, ORDER, seen, source, stockOf, type Group, type Item, type Link as L } from '@/lib/explore/model';
import { go, type Scope } from '@/lib/explore/scope';
import { count } from '@/lib/explore/sides';
import { chips, day, factsIn, itemAt, joined, linkWord, nameOf, nextDates, plural, pointOf, pointWords, type Joined } from './build';
import { Card, Cards, Chip, cx, Fill, Foot, Fx, Head, Ico, Line, Lines, Panel, Row, Strip, Ticks, Tile } from './parts';

export interface Box { icon: IconName; label: string; value: string; href?: string; out?: string }
export const Boxes = ({ boxes }: { boxes: Box[] }) => <div className="x-boxes">{boxes.map(b => <div key={b.label} className="x-box"><Ico n={b.icon} /><span>{b.label}</span>{b.href ? <Link href={b.href} prefetch={false}>{b.value}</Link> : b.out ? <a href={b.out} target="_blank" rel="noopener noreferrer">{b.value}<Ico n="out" /></a> : <b>{b.value}</b>}</div>)}{boxes.length === 1 && <Fill />}</div>;

/** How many links there are in each group, in the order of the page. */
export const counts = (s: Scope, k: string) => ORDER.map(g => ({ g, n: linksOf(s.x, k, g).length })).filter(c => c.n);
/** What one piece of news does, in its own words such as "Price down". The name of the group only says which way. */
export const doing = (s: Scope, i: Item, g: Group) => { const of = new Map<string, { label: string; tone: Group; mark: MarkName; n: number }>(); for (const e of s.x.effects.get(i.id) ?? []) if (e.group === g) { const o = of.get(e.word); if (o) o.n++; else of.set(e.word, { label: e.word, tone: e.tone, mark: e.mark, n: 1 }); } return [...of.values()]; };
/** Fewer links than this are quicker to read than to see. */
const PICTURE = 15;
/** What a group is called on the page of this item. */
export function titleOf(s: Scope, i: Item, g: Group, links = linksOf(s.x, i.key, g)): string {
  if (i.kind === 'fact' && (g === 'more' || g === 'less')) return doing(s, i, g).map((o, n) => (n ? o.label.toLowerCase() : o.label)).join(', ') || GROUPS[g].short;
  if (i.kind === 'fact') return ({ bull: 'Bullish for', bear: 'Bearish for', supports: 'Supports', contradicts: 'Contradicts', mentions: 'What it mentions' } as Partial<Record<Group, string>>)[g] ?? GROUPS[g].title;
  if (g === 'bull' || g === 'bear') { const co = stockOf(s.x, i.key); return `${GROUPS[g].short} for ${co ? s.x.item.get(co)!.name : i.name}`; }
  if (i.kind === 'idea' && (g === 'supports' || g === 'contradicts')) return `Facts that ${g === 'supports' ? 'support' : 'contradict'} the idea`;
  if (g === 'facts' && i.word === 'Country') return 'News and facts';
  if (g === 'where') return i.word === 'Country' || links.length > 1 && i.kind === 'place' ? 'Companies, offices and sites here' : 'Where it is';
  if (i.word === 'Country' && g === 'comp' && links.every(l => l.to.startsWith('person:'))) return 'People in its government';
  const heads = new Set(links.map(l => l.head));
  if (heads.size === 1 && links[0]?.head && g !== 'ideas') return links[0].head;
  if (i.kind === 'topic') { if (g === 'supply') return `Who supplies ${i.name}`; if (g === 'also') return `Also linked to ${i.name}`; if (g === 'facts') return 'Facts'; if (g === 'ideas') return 'Ideas and beliefs'; }
  if (i.kind === 'belief') { if (g === 'agree') return 'Who and what agrees'; if (g === 'disagree') return 'Who and what conflicts'; if (g === 'ideas') return 'Ideas, topics and other beliefs'; }
  if (i.kind === 'person') { if (g === 'agree') return `Beliefs ${i.name} shares`; if (g === 'disagree') return `Beliefs ${i.name} disputes`; if (g === 'quotes') return `What ${i.name} said`; if (g === 'comp') return `Where ${i.name} works`; if (g === 'forecasts') return `What ${i.name} predicts`; }
  if (i.kind === 'idea') { if (g === 'comp') return 'The stock behind this idea'; if (g === 'ideas') return 'Topics and beliefs'; }
  if (i.kind === 'lead' && g === 'comp') return 'Companies it points to';
  if (i.kind === 'forecast' && g === 'comp') return 'Who says it';
  if (i.kind === 'date' && g === 'mentions') return 'What this date is about';
  if (g === 'agree') return 'Beliefs it agrees with'; if (g === 'disagree') return 'Beliefs it conflicts with';
  return GROUPS[g].title;
}

/** Two things worth knowing before anything else. */
export function boxesFor(s: Scope, i: Item): Box[] {
  const { x } = s, out: Box[] = [], ideas = linksOf(x, i.key, 'ideas').filter(l => l.to.startsWith('idea:')).map(l => itemAt(s, l.to)), next = nextDates(s, i.key), when = (d: Item, label: string): Box => ({ icon: 'date', label: `${label}, ${day(x, d.on!)}`, value: d.name, href: go(s, d) });
  const open = (it: Item, label: string): Box => ({ icon: it.icon, label, value: it.name, href: go(s, it) });
  if (i.kind === 'idea') { const co = linksOf(x, i.key, 'comp')[0]; if (co) out.push(open(itemAt(s, co.to), 'The stock behind this idea')); }
  if (i.kind === 'belief') {
    const g = x.d.grades.find(o => o.id === i.id)!, yes = g.parts.filter(p => p.got === 'yes').length, { agree: a, disagree: b } = count(x, i);
    out.push({ icon: 'calculator', label: 'Grade from the numbers', value: g.opinion ? 'An opinion, no numbers looked up' : g.grade ? `${GRADES[g.grade]}, ${yes} of ${plural(g.parts.filter(p => p.got !== 'unknown').length, 'test')} passed` : 'Not tested yet' });
    out.push({ icon: 'person', label: g.stand === 'contested' ? 'Contested' : 'Both sides', value: a + b ? sidesOf(a, b) : 'Nobody yet' });
  }
  if (i.kind === 'person') {
    const yes = linksOf(x, i.key, 'agree'), qs = x.d.voices.quotes.filter(q => q.who === i.id && q.turned && q.turned !== 'open');
    if (yes.length) out.push({ icon: 'belief', label: 'Shares these beliefs', value: yes.slice(0, 2).map(l => itemAt(s, l.to).name).join(', ') + (yes.length > 2 ? ` and ${yes.length - 2} more` : ''), href: go(s, i, 'page') });
    if (qs.length) out.push({ icon: 'quote', label: 'Past calls', value: TURNS.map(([t, w]) => [qs.filter(q => q.turned === t).length, w] as const).filter(([n]) => n).map(([n, w]) => `${n} ${w}`).join(', ') });
  }
  if (i.kind === 'fact') { const f = x.m.fact.get(i.id)!, src = source(f.src); if (src) out.push({ icon: 'news', label: 'Source', value: src.host, out: src.url }); out.push({ icon: 'date', label: seen(f) ? 'Checked on' : 'Happened on', value: day(x, f.on) }); }
  if (i.kind === 'forecast') { const c = x.d.calls.find(o => o.id === i.id)!; out.push(open(itemAt(s, maker(x, c.who)), 'Who says it'), { icon: 'date', label: 'Should happen by', value: day(x, c.by) }); }
  if (i.kind === 'date') { const d = x.dated.get(i.key)!, src = source(d.src); out.push({ icon: 'date', label: d.guess ? 'Our estimate of the day' : 'Day', value: day(x, i.on!) }); if (src) out.push({ icon: 'news', label: 'Source', value: src.host, out: src.url }); }
  if (i.kind === 'lead') { const l = x.m.lead.get(i.id)!; if (l.need) { const t = linksOf(x, i.key, 'ideas')[0]; if (t) out.push(open(itemAt(s, t.to), 'Topic')); } out.push({ icon: 'date', label: 'Found on', value: day(x, l.on) }); }
  if (i.kind === 'topic') { const n = x.m.need.get(i.id); if (n?.events.length) { const more = n.events.filter(e => e.way === 'presses').length, of = n.events.length; out.push(more * 2 >= of ? { icon: 'signal', label: 'Under more pressure', value: `${more} of ${plural(of, 'news item')}` } : { icon: 'signal', label: 'Under less pressure', value: `${of - more} of ${plural(of, 'news item')}` }); } }
  if (ideas.length && i.kind !== 'belief' && i.kind !== 'idea') out.push(open(ideas[0], ideas.length === 1 ? `The idea about ${i.name}` : `Ideas about ${i.name}: 1 of ${ideas.length}`));
  if (next[0]) out.push(when(next[0], 'Next date'));
  if (out.length < 2 && next[1]) out.push(when(next[1], 'After that'));
  if (out.length < 2) { const f = factsIn(s, i.key)[0]; if (f && i.kind !== 'fact') out.push({ icon: 'news', label: `Latest fact, ${day(x, f.on)}`, value: itemAt(s, `fact:${f.id}`).name, href: go(s, `facts/${f.id}`) }); }
  if (out.length < 2) { const l = linksOf(x, i.key).filter(o => !/^(fact|date|quote|cause):/.test(o.to) && o.group !== 'where').sort((a, b) => linkCount(x, b.to) - linkCount(x, a.to))[0]; if (l) out.push(open(itemAt(s, l.to), `${l.back.replace(/^./, c => c.toUpperCase())} ${i.name}`)); }
  return out.slice(0, 2);
}
/** How many are on each side, in words. */
export const sidesOf = (a: number, b: number) => `${a} ${a === 1 ? 'agrees' : 'agree'}, ${b} ${b === 1 ? 'conflicts' : 'conflict'}`;
export const GRADES = { strong: 'Strong', building: 'Growing', thin: 'Weak' } as const;
export const TURNS = [['right', 'right'], ['late', 'late'], ['mixed', 'partly right'], ['wrong', 'wrong']] as const;

/** The top of every item: what it is on the left, how it is linked on the right. */
export function Top({ s, i, side }: { s: Scope; i: Item; side?: ReactNode }) {
  // a badge has room for a cut name, the top of its own page does not need one
  const title = i.name.endsWith('…') && i.full.length <= 90 ? i.full : i.name, c = counts(s, i.key), about = i.kind === 'idea' || i.kind === 'lead' ? i.about : i.about ?? (i.full !== title ? i.full : undefined), fx = i.kind === 'fact' ? s.x.effects.get(i.id)?.[0] : undefined, point = pointOf(s, i), tick = i.ticker ? `Stock market symbol ${i.ticker}` : undefined;
  return (
    <Hero icon={i.icon} word={<><span>{i.word}</span>{i.ticker && <span className="x-tick" aria-label={tick}>{i.ticker}</span>}</>} title={title} about={about} boxes={boxesFor(s, i)} sum={linkWord(s, i.key)}
      side={<>{side}{point && <span>{pointWords(point)}</span>}{fx && <Fx tone={fx.tone} mark={fx.mark} word={fx.word}><span className="x-name"><Ico n={itemAt(s, fx.on).icon} /><span>{itemAt(s, fx.on).name}</span></span></Fx>}{chips(s, i).map(t => <Chip key={t.name} i={t} soft />)}</>}>
      {c.length > 0 && <>{c.reduce((n, o) => n + o.n, 0) >= PICTURE && <div className="x-tw"><Ticks groups={c.map(o => ({ tone: o.g, n: o.n }))} /></div>}<Counts list={c.flatMap(o => { const href = `#${o.g}`, does = i.kind === 'fact' && (o.g === 'more' || o.g === 'less') ? doing(s, i, o.g) : []; return does.length ? does.map(({ label, tone, n }) => ({ label, tone, n, href })) : [{ tone: o.g, ...(i.kind !== 'fact' && (o.g === 'bull' || o.g === 'bear') ? { label: titleOf(s, i, o.g), wide: true } : { label: GROUPS[o.g].short }), n: o.n, href }]; })} /></>}
    </Hero>
  );
}
/** The first row of any page: what it is on the left, numbers on the right. */
export const Hero = ({ icon, word, side, title, about, why, boxes, sum, mark, children }: { icon: IconName; word: ReactNode; side?: ReactNode; title: string; about?: string; /** Since when it is here, and why. */ why?: string; boxes: Box[]; sum: string; /** Its icon, where the numbers are not links. */ mark?: IconName; children: ReactNode }) => (
  <Row cols={[2, 1]} className="x-top">
    <div className="x-id">
      <div className="x-kind"><Ico n={icon} />{typeof word === 'string' ? <span>{word}</span> : word}{side && <span className="x-side">{side}</span>}</div>
      <div className="x-title"><h1>{title}</h1>{about && <p>{about}</p>}{why && <p>{why}</p>}</div>
      {boxes.length > 0 && <Boxes boxes={boxes} />}
    </div>
    <div className="x-sum"><div className="x-ph"><Tile n={mark ?? 'link'} tone={mark ? undefined : 'link'} /><h2>{sum}</h2></div>{children}<Fill /></div>
  </Row>
);
export const Counts = ({ list }: { list: { tone?: Group; icon?: IconName | MarkName; label: string; n: number | string; href?: string; /** A long label, on a row of its own. Comes before the short ones. */ wide?: boolean }[] }) => (
  <ul className={cx('x-counts', list.length > 4 && 'two')}>{list.map(c => <li key={c.label} className={list.length > 4 && c.wide ? 'wide' : undefined}>{c.icon ? <Ico n={c.icon} /> : <i className={`t-${c.tone}`} />}{c.href?.startsWith('/') ? <Link href={c.href} prefetch={false}>{c.label}</Link> : c.href ? <a href={c.href}>{c.label}</a> : <span>{c.label}</span>}<b>{c.n}</b></li>)}{list.length > 4 && list.filter(c => !c.wide).length % 2 === 1 && <li className="x-fill" aria-hidden="true" />}</ul>
);

/* ---------- Panels of links ---------- */
/** An item with the way it is linked to the page's own item. */
export function LinkCard({ s, self, j, lines }: { s: Scope; self: Item; j: Joined; lines?: 2 | 3 }) {
  const me = nameOf(s, self), quote = j.i.kind === 'quote', isDate = j.i.kind === 'date';
  if (isDate) return <Card icon={j.i.icon} name={j.i.name} href={go(s, j.i)} date={day(s.x, j.i.on!)} lines={2} />;
  return <Card icon={j.i.icon} name={j.i.name} about={quote ? undefined : j.note ?? j.i.about} href={go(s, j.i)} lines={lines ?? 2} legs={j.links.slice(0, 3).map(l => ({ say: l.back, i: me, past: l.when === 'past' }))} />;
}
/** A fact with what it is linked to. Who it is good or bad for as an investment comes first, unless the heading above already says so (`named`). */
export function FactCard({ s, id, self, named }: { s: Scope; id: string; self?: string; named?: boolean }) {
  const { x } = s, f = x.m.fact.get(id)!, said = new Set((x.effects.get(id) ?? []).map(e => e.on)), all = [...new Set((x.links.get(`fact:${id}`) ?? []).map(l => l.to))].filter(k => k !== self), gains = (x.effects.get(id) ?? []).filter(e => (e.group === 'bull' || e.group === 'bear') && e.on !== self && !(named && e.on === stockOf(x, self ?? ''))), show = [...all.filter(k => !said.has(k)), ...all.filter(k => said.has(k))].filter(k => !k.startsWith('cause:') && !gains.some(e => e.on === k));
  return (
    <li className="x-fact">
      <Link className="x-n" href={go(s, `facts/${id}`)} prefetch={false}>{f.text}</Link>
      <span className="x-one wrap">{gains.map(e => <Fx key={e.on + e.word} tone={e.tone} mark={e.mark} word={e.word}><span className="x-name"><Ico n={itemAt(s, e.on).icon} /><span>{itemAt(s, e.on).name}</span></span></Fx>)}
        {show[0] ? <span className="x-one"><Chip i={nameOf(s, show[0])} />{show.length > 1 && <span className="x-chip soft count">+{show.length - 1}</span>}</span> : !gains.length && <span className="x-none">–</span>}</span>
      <Foot day={day(x, f.on)} read={seen(f)} src={source(f.src)} />
    </li>
  );
}

const FEW = 3;
interface P { g: Group; title: string; links: L[]; list: Joined[]; kind: 'lines' | 'cards' }
function panels(s: Scope, i: Item): P[] {
  const all = counts(s, i.key).map(c => c.g), join = i.kind !== 'topic' && i.kind !== 'idea' && all.includes('ideas') && all.includes('dates') && linksOf(s.x, i.key, 'dates').length < 4;
  return all.filter(g => !(join && g === 'dates')).map(g => {
    const links = linksOf(s.x, i.key, ...(g === 'ideas' && join ? ['ideas', 'dates'] as Group[] : [g]));
    const cards = !FACTS.includes(g) && !['forecasts', 'quotes', 'dates'].includes(g);
    return { g, links, list: joined(s, links), title: g === 'ideas' && join ? 'Ideas, topics and dates' : titleOf(s, i, g, links), kind: cards ? 'cards' : 'lines' };
  });
}
const more = (s: Scope, i: Item, p: P, shown: number) => (p.list.length > shown ? { right: `All ${p.list.length}`, href: `${go(s, i, 'page')}#${p.g}` } : { right: p.list.length });

function LinesPanel({ s, i, p, show, tight }: { s: Scope; i: Item; p: P; show: number; /** Three beside each other: the names need the room. */ tight?: boolean }) {
  return (
    <Panel id={p.g}><Head mark={GROUPS[p.g].mark} tone={p.g} title={p.title} {...more(s, i, p, show)} />
      <Lines>{p.list.slice(0, show).map(({ i: o }) => <Line key={o.key} icon={o.icon} name={o.name} href={go(s, o)} right={tight && p.g !== 'forecasts' && o.kind !== 'date' ? undefined : o.kind === 'fact' ? (p.g === 'forecasts' ? source(s.x.m.fact.get(o.id)!.src)?.host ?? day(s.x, o.on!) : day(s.x, o.on!)) : o.on ? day(s.x, o.on) : undefined} />)}</Lines>
    </Panel>
  );
}
function CardsPanel({ s, i, p, cols, show }: { s: Scope; i: Item; p: P; cols: number; show: number }) {
  const n = Math.min(show, p.list.length), rest = (cols - (n % cols)) % cols;
  return (
    <Panel id={p.g}><Head mark={GROUPS[p.g].mark} tone={p.g} title={p.title} {...more(s, i, p, show)} />
      <Cards cols={cols}>{p.list.slice(0, show).map(j => <LinkCard key={j.i.key} s={s} self={i} j={j} />)}{Array.from({ length: rest }, (_, k) => <li key={k} className="x-fill" aria-hidden="true" />)}</Cards>
    </Panel>
  );
}

/** Rows of panels that fill the width: short lists side by side, then the biggest group of links with room for two columns, then the rest in pairs. */
export function Explore({ s, i, only }: { s: Scope; i: Item; /** Leave these groups out. */ only?: (g: Group) => boolean }) {
  const all = panels(s, i).filter(p => !only || only(p.g)), lists = all.filter(p => p.kind === 'lines'), cards = all.filter(p => p.kind === 'cards'), rows: ReactNode[] = [];
  const listRow = (ps: P[]) => { const show = Math.min(ps.length > 2 ? FEW : ps.length > 1 ? 5 : 10, Math.max(...ps.map(p => p.list.length))); rows.push(<Row key={ps[0].g} cols={ps.map(() => 1)}>{ps.map(p => <LinesPanel key={p.g} s={s} i={i} p={p} show={show} tight={ps.length > 2} />)}</Row>); };
  const facts = lists.filter(p => FACTS.includes(p.g)), late = lists.filter(p => !FACTS.includes(p.g));
  // one short list alone would leave the width empty, so the others come up beside it
  if (facts.length === 1 && late.length) facts.push(...late.splice(0, 2));
  for (let n = 0; n < facts.length; n += 3) listRow(facts.slice(n, n + 3));
  const left = [...cards], big = [...cards].sort((a, b) => b.list.length - a.list.length)[0];
  if (big && left.length > 1 && big.list.length > 3) {
    left.splice(left.indexOf(big), 1);
    const by = left.splice(Math.max(0, left.findIndex(p => p.g === 'ideas' || p.g === 'also')), 1)[0], show = Math.min(5, Math.max(Math.ceil(big.list.length / 2), by.list.length));
    rows.push(<Row key={big.g} cols={[2, 1]}><CardsPanel s={s} i={i} p={big} cols={2} show={show * 2} /><CardsPanel s={s} i={i} p={by} cols={1} show={show} /></Row>);
  }
  while (left.length) {
    const ps = left.splice(0, left.length === 3 ? 3 : left.length === 1 ? 1 : 2), cols = ps.length === 1 ? Math.min(3, ps[0].list.length) : 1, show = Math.min(ps.length === 1 ? 12 : 4, Math.max(...ps.map(p => p.list.length)));
    rows.push(<Row key={ps[0].g} cols={ps.map(() => 1)}>{ps.map(p => <CardsPanel key={p.g} s={s} i={i} p={p} cols={cols} show={show} />)}</Row>);
  }
  for (let n = 0; n < late.length; n += 3) listRow(late.slice(n, n + 3));
  return <>{rows.map((r, n) => <div key={n} className="x-band"><Strip />{r}</div>)}</>;
}
