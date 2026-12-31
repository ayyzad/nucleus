/** One item as a page to read: every fact, every link and every date, with nothing left for another page. */
import type { ReactNode } from 'react';
import type { Fact, Outlook, View } from '@/lib/desk/types';
import type { IconName, MarkName } from '@/lib/explore/icons';
import { LOOKS, GROUPS, linkCount, linksOf, ORDER, others, source, type Group, type Item, type Link as L } from '@/lib/explore/model';
import { go, to, type Scope } from '@/lib/explore/scope';
import { Book, day, factsIn, itemAt, joined, lower, nameOf, nextDates, plural } from './build';
import { FactCard, GRADES, LinkCard, titleOf } from './Item';
import { Rows, type RowOf } from './live';
import { Card, Cards, Chip, Head, Ico, Line, Lines, Panel, Row, Steps, Strip, Ticks } from './parts';
import { FactTable, LinkTable, QuoteTable } from './tables';
import { OPEN_HEAD } from '@/lib/explore/ties';

export const Bands = ({ rows }: { rows: (ReactNode | false | null | undefined)[] }) => <>{rows.filter(Boolean).map((r, n) => <div key={n} className="x-band"><Strip />{r}</div>)}</>;
/** One panel over the whole width. */
export const Wide = ({ id, children }: { id?: string; children: ReactNode }) => <Row cols={[1]}><Panel id={id} fill={false}>{children}</Panel></Row>;
export const Text = ({ mark, tone, title, right, children }: { mark: IconName | MarkName; tone?: Group | 'link'; title: string; right?: ReactNode; children: ReactNode }) => <Panel><Head mark={mark} tone={tone} title={title} right={right} /><div className="x-prose">{children}</div></Panel>;
/** Shares a number of panels out over as few rows as fit, with nearly the same number in each. */
export function share<T>(list: T[], most: number): T[][] { const rows = Math.ceil(list.length / most), out: T[][] = []; for (let r = 0, at = 0; r < rows; r++) { const n = Math.ceil((list.length - at) / (rows - r)); out.push(list.slice(at, at += n)); } return out; }

/* ---------- Facts ---------- */
const SIDES: [Group, Group][] = [['bull', 'bear'], ['supports', 'contradicts'], ['more', 'less']];
/** What speaks one way beside what speaks the other way. The shorter side ends with the next date, if there is room. */
function Sides({ s, i, date }: { s: Scope; i: Item; date?: boolean }) {
  return <>{SIDES.map(([a, b]) => {
    const all = [a, b].map(g => ({ g, facts: factsIn(s, i.key, g) })), full = all.filter(x => x.facts.length), next = date ? nextDates(s, i.key)[0] : undefined;
    if (!full.length) return null;
    const gap = Math.abs(all[0].facts.length - all[1].facts.length), short = all[0].facts.length <= all[1].facts.length ? 0 : 1;
    if (full.length === 1) { const { g, facts } = full[0], cols = Math.min(2, facts.length); return <div key={a} className="x-band"><Strip /><Wide id={g}><Head mark={GROUPS[g].mark} tone={g} title={titleOf(s, i, g)} right={facts.length} /><Cards cols={cols}>{facts.map(f => <FactCard key={f.id} s={s} id={f.id} self={i.key} />)}{facts.length % cols === 1 && cols > 1 && <li className="x-fill" aria-hidden="true" />}</Cards></Wide></div>; }
    return <div key={a} className="x-band"><Strip /><Row cols={[1, 1]}>{all.map(({ g, facts }, n) => (
      <Panel key={g} id={g}><Head mark={GROUPS[g].mark} tone={g} title={titleOf(s, i, g)} right={facts.length} /><ul className="x-facts">{facts.map(f => <FactCard key={f.id} s={s} id={f.id} self={i.key} />)}</ul>
        {next && gap > 0 && n === short && <NextDate s={s} i={next} self={i} />}
      </Panel>))}</Row></div>;
  })}</>;
}
function NextDate({ s, i, self }: { s: Scope; i: Item; self: Item }) {
  const about = joined(s, linksOf(s.x, i.key, 'mentions')).filter(j => j.i.key !== self.key).slice(0, 2);
  return <div className="x-next"><Strip /><Head mark="date" title="Next date to watch" right={day(s.x, i.on!)} href={go(s, i)} /><div className="x-prose"><p>{i.full}</p>{about.length > 0 && <span className="x-one wrap">{about.map(j => <Chip key={j.i.key} i={nameOf(s, j.i)} />)}</span>}</div></div>;
}
const MOST = 60;
/** Every fact that takes no side. Very long lists go on in the list of all facts. */
function OtherFacts({ s, i, facts, g = 'facts', title, extra }: { s: Scope; i: Item; facts: Fact[]; g?: Group; title?: string; extra?: Item[] }) {
  const n = facts.length + (extra?.length ?? 0), name = title ?? titleOf(s, i, g);
  return <Wide id={g}><Head mark={GROUPS[g].mark} tone={g} title={name} right={n > MOST ? `All ${n}` : n} href={n > MOST ? to(`facts?about=${i.key}`, s.theme) : undefined} /><FactTable s={s} label={name} self={i.key} facts={facts.slice(0, MOST)} extra={extra} cols={g === 'forecasts' ? ['mentions', 'links'] : undefined} /></Wide>;
}

/* ---------- Links ---------- */
const TABLED = 8;
/** Suppliers and customers as tables, each under the words that say who they are. Smaller groups as cards beside each other. */
function linkBands(s: Scope, i: Item, groups: Group[]): ReactNode[] {
  const out: ReactNode[] = [], small: Group[] = [];
  for (const g of groups) {
    const links = linksOf(s.x, i.key, g);
    if (!links.length) continue;
    if (g !== 'supply' && joined(s, links).length <= TABLED) { small.push(g); continue; }
    const by = new Map<string, L[]>();
    for (const l of links) { const h = g === 'supply' && i.kind !== 'topic' ? l.head ?? (l.when === 'plan' ? OPEN_HEAD : titleOf(s, i, g)) : titleOf(s, i, g); by.set(h, [...(by.get(h) ?? []), l]); }
    // one or two of a kind are not worth a table each
    const few = by.size > 2 ? [...by].filter(([, ls]) => ls.length < 2) : [];
    if (few.length > 1) { few.forEach(([h]) => by.delete(h)); by.set(by.size ? `Other ${lower(titleOf(s, i, g))}` : titleOf(s, i, g), few.flatMap(([, ls]) => ls)); }
    [...by].forEach(([h, ls], n) => out.push(<Wide id={n ? undefined : g}><Head mark={GROUPS[g].mark} tone={g} title={h} right={joined(s, ls).length} /><LinkTable s={s} self={i} links={ls} label={h} /></Wide>));
  }
  for (const row of share(small, 3)) out.push(<Row cols={row.map(() => 1)}>{row.map(g => { const list = joined(s, linksOf(s.x, i.key, g)), cols = row.length === 1 ? Math.min(3, list.length) : 1, rest = (cols - (list.length % cols)) % cols; return <Panel key={g} id={g}><Head mark={GROUPS[g].mark} tone={g} title={titleOf(s, i, g)} right={list.length} /><Cards cols={cols}>{list.map(j => <LinkCard key={j.i.key} s={s} self={i} j={j} lines={3} />)}{Array.from({ length: rest }, (_, k) => <li key={k} className="x-fill" aria-hidden="true" />)}</Cards></Panel>; })}</Row>);
  return out;
}
export function DatesPanel({ s, i, title = 'Dates' }: { s: Scope; i: Item; title?: string }) {
  const list = joined(s, linksOf(s.x, i.key, 'dates'));
  return <Panel id="dates"><Head mark="date" title={title} right={list.length} /><Lines>{list.map(j => <Line key={j.i.key} icon="date" name={j.i.name} href={go(s, j.i)} right={day(s.x, j.i.on!)} />)}</Lines></Panel>;
}

/* ---------- What the market expects, next to what we read ---------- */
const pct = (v?: number) => (v === undefined ? '–' : `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`), num = (v?: number, d = 2) => (v === undefined ? '–' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
function Expected({ s, o }: { s: Scope; o: Outlook }) {
  const src = source(o.src), need = o.needs_low !== undefined && o.needs_high !== undefined ? `${pct(o.needs_low)} to ${pct(o.needs_high)} a year` : `${pct(o.needs_low ?? o.needs_high)} a year`;
  const facts: [string, string][] = [['Share price', num(o.price)], ['Average target of analysts', num(o.target)], ['Price for each dollar of yearly profit', num(o.pe, 1)], ['Sales growth they expect next year', pct(o.sales)], ['Profit growth they expect next year', pct(o.eps)], ['Profit growth the price already assumes', need]];
  return <Panel id="market"><Head mark="calculator" title="What analysts expect" right={src ? <a className="x-src" href={src.url} target="_blank" rel="noopener noreferrer">{day(s.x, o.on)}, {src.host}<Ico n="out" /></a> : day(s.x, o.on)} /><dl className="x-dl">{facts.filter(([, v]) => !v.startsWith('–')).map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl></Panel>;
}
const VS = { more: ['We expect more', 'bull', 'bull'], less: ['We expect less', 'bear', 'bear'], same: ['The same', 'open', 'facts'], cannot_tell: ['Cannot tell', 'open', 'facts'] } as const;
function Views({ s, list }: { s: Scope; list: View[] }) {
  const rows = list.map((v): RowOf => ({ id: v.id, cells: [{ t: 'text', v: v.title, day: day(s.x, v.on) }, { t: 'badge', v: VS[v.analysts][0], mark: VS[v.analysts][1], tone: VS[v.analysts][2] }, { t: 'badge', v: VS[v.price][0], mark: VS[v.price][1], tone: VS[v.price][2] }, { t: 'text', v: v.ours, soft: 1, more: [v.missing && `What we could not find: ${lower(v.missing)}.`, v.would_change && `What would change it: ${lower(v.would_change)}.`].filter((x): x is string => !!x) }] }));
  return <Rows label="Our reading next to the market" cols={[{ name: 'What we think', w: 366 }, { name: 'Against analysts', w: 180 }, { name: 'Against the price', w: 180 }, { name: 'Why', w: 450, late: true }]} rows={rows} names={new Book(s).names} />;
}
function market(s: Scope, i: Item): ReactNode[] {
  const o = s.x.m.outlook.get(i.id), v = s.x.m.views.get(i.id) ?? [];
  return [v.length > 0 && <Wide id="views"><Head mark="calculator" title="Our reading next to the market" note="An idea is only worth something where these differ" right={v.length} /><Views s={s} list={v} /></Wide>, o && <Row cols={[1]}><Expected s={s} o={o} /></Row>];
}

/* ---------- Pages with a shape of their own ---------- */
function IdeaPage({ s, i }: { s: Scope; i: Item }) {
  const { x } = s, d = x.m.idea.get(i.id)!, near = joined(s, linksOf(x, i.key, 'ideas')), rest = factsIn(s, i.key, 'facts'), said = joined(s, linksOf(x, i.key, 'forecasts')), none = new Book(s).names, SEVEN = 7;
  const text = (v: string): RowOf['cells'][number] => ({ t: 'text', v }), would = x.d.calls.flatMap(c => c.would.filter(w => w.idea === i.id).map(w => ({ c, w }))), book = new Book(s);
  return <><Sides s={s} i={i} /><Bands rows={[
    (d.breaks.length > 0 || d.act.length > 0) && <Row cols={d.breaks.length && d.act.length ? [2, 1] : [1]}>
      {d.breaks.length > 0 && <Panel><Head mark="warning" tone="bear" title="What would prove this idea wrong" right={d.breaks.length} /><Rows label="What would prove this idea wrong" names={none} cols={[{ name: 'What happens', w: 4 }, { name: 'By', w: 1, right: true }]} rows={[...d.breaks].map((b, n) => ({ id: `${n}`, cells: [text(b.what), { t: 'num', v: day(x, b.by) }] }))} /></Panel>}
      {d.act.length > 0 && <Panel><Head mark="bull" tone="bull" title="What would make this idea stronger" right={d.act.length} /><Rows label="What would make this idea stronger" names={none} cols={[{ name: 'What happens', w: 1 }]} rows={d.act.map((a, n) => ({ id: `${n}`, cells: [text(a)] }))} /></Panel>}
    </Row>,
    <Row cols={linksOf(x, i.key, 'dates').length ? [1, 1] : [1]}>
      <Panel id="ideas"><Head mark="topic" title="Topics and beliefs" right={near.length} /><Lines>{near.map(j => <Line key={j.i.key} icon={j.i.icon} name={j.i.name} href={go(s, j.i)} right={plural(linkCount(x, j.i.key), 'link')} />)}</Lines></Panel>
      {linksOf(x, i.key, 'dates').length > 0 && <DatesPanel s={s} i={i} />}
    </Row>,
    d.asks.length > 0 && <Wide><Head mark="idea" title="How this idea holds up" note={d.asks.length > SEVEN ? 'The same seven questions for every idea, then more about price, size and timing' : d.asks.length === SEVEN ? 'The same seven questions for every idea' : undefined} right={d.asks.length} /><Rows label="How this idea holds up" names={none} cols={[{ name: 'Question', w: 500 }, { name: 'Answer', w: 676 }]} rows={d.asks.map((a, n) => ({ id: `${n}`, cells: [text(a.q), { t: 'text', v: a.a, soft: 1 }] }))} /></Wide>,
    (d.worth || d.leader) && <Row cols={d.worth && d.leader ? [1, 1] : [1]}>
      {d.worth && <Text mark="money" title="What the whole company costs"><p>{d.worth}</p></Text>}
      {d.leader && <Text mark="person" title="Who runs it" right={d.leader.grade}><p><b>{d.leader.name}.</b> {d.leader.why}</p></Text>}
    </Row>,
    (d.since_then?.length ?? 0) > 0 && <Wide><Head mark="news" title="What later news did to it" right={d.since_then!.length} /><Rows label="What later news did to it" names={none} cols={[{ name: 'What happened', w: 5 }, { name: 'Effect', w: 1 }, { name: 'Day', w: 1, right: true }]} rows={d.since_then!.map((o, n) => ({ id: `${n}`, cells: [text(o.why), { t: 'badge', v: o.how === 'helps' ? 'Bullish' : 'Bearish', mark: o.how === 'helps' ? 'bull' : 'bear', tone: o.how === 'helps' ? 'bull' : 'bear' }, { t: 'num', v: day(x, o.on) }] }))} /></Wide>,
    rest.length > 0 && <OtherFacts s={s} i={i} facts={rest} title="Also read for this idea" />,
    said.length > 0 && <Wide id="forecasts"><Head mark="forecast" title="Forecasts by others that would change it" note="Not our view. Each one is followed until its day" right={would.length} /><Rows label="Forecasts by others that would change it" cols={[{ name: 'Forecast', w: 520 }, { name: 'If it comes true', w: 200 }, { name: 'Why', w: 456, late: true }]} rows={would.map(({ c, w }): RowOf => ({ id: c.id, href: go(s, itemAt(s, `forecast:${c.id}`)), cells: [{ t: 'text', v: c.says, day: `By ${day(x, c.by)}` }, { t: 'badge', v: w.how === 'helps' ? 'Bullish' : 'Bearish', mark: w.how === 'helps' ? 'bull' : 'bear', tone: w.how === 'helps' ? 'bull' : 'bear' }, { t: 'text', v: w.why ?? '', soft: 1 }] }))} names={book.names} /></Wide>,
    ...linkBands(s, i, ['comp']),
  ]} /></>;
}

const GOT = { yes: ['Supports', 'supports', 'supports'], no: ['Contradicts', 'contradicts', 'contradicts'], unknown: ['No numbers', 'open', 'facts'] } as const;
/** Who holds a view: where they work, what they said, and whether they gain from it. */
function Holders({ s, belief, side }: { s: Scope; belief: string; side: 'agree' | 'disagree' }) {
  const { x } = s, book = new Book(s), by = new Map<string, (typeof x.d.voices.quotes)[number][]>();
  for (const q of x.d.voices.quotes) if (q.sides.some(o => o.belief === belief && o.side === side)) by.set(q.who, [...(by.get(q.who) ?? []), q]);
  const people = [...by].map(([who, qs]) => ({ who, qs: qs.sort((a, b) => a.on.localeCompare(b.on)) })).sort((a, b) => a.qs[0].on.localeCompare(b.qs[0].on));
  if (!people.length) return null;
  const title = side === 'agree' ? 'Who agrees' : 'Who disagrees', GAIN = { yes: 'Yes', no: 'No', unclear: 'Unclear' };
  const rows = people.map(({ who, qs }): RowOf => { const p = x.profile.get(who), q = qs[0], k = book.links(`person:${who}`); return { id: who, href: go(s, itemAt(s, k)), cells: [
    { t: 'name', k, about: p?.role ?? itemAt(s, k).about }, { t: 'links', of: [k], own: 1 }, { t: 'found', v: `“${q.words}”`, all: [{ v: `“${q.words}”`, src: source(q.src) }, ...(q.where ? [{ v: q.where, src: null }] : [])] }, { t: 'text', v: GAIN[q.gains], more: q.gains !== 'no' && p?.stake ? [p.stake] : undefined }, { t: 'num', v: q.on.length < 10 ? q.on : day(x, q.on) }] }; });
  return <Wide id={side}><Head mark={GROUPS[side].mark} tone={side} title={title} right={people.length} /><Rows label={title} cols={[{ name: 'Name', w: 214 }, { name: 'Links', w: 262, late: true }, { name: 'What they said', w: 400 }, { name: 'Stands to gain', w: 160, late: true }, { name: 'First said', w: 140, right: true }]} rows={rows} names={book.names} /></Wide>;
}
export function BeliefPage({ s, i }: { s: Scope; i: Item }) {
  const { x } = s, g = x.d.grades.find(o => o.id === i.id)!, c = x.d.compass.beliefs.find(b => b.id === i.id), measured = g.parts.filter(p => p.got !== 'unknown'), yes = measured.filter(p => p.got === 'yes').length;
  const sides = (side: 'agree' | 'disagree') => new Set(x.d.voices.quotes.filter(q => q.sides.some(o => o.belief === i.id && o.side === side)).map(q => q.who)), a = sides('agree'), b = sides('disagree'), n = a.size + b.size, all = new Set([...a, ...b]);
  const also = new Map<string, number>();
  for (const who of all) for (const k of new Set(linksOf(x, `person:${who}`, 'agree').map(l => l.to))) if (k !== i.key) also.set(k, (also.get(k) ?? 0) + 1);
  const ideas = joined(s, linksOf(x, i.key, 'ideas')), of = (k: string) => ideas.filter(j => j.i.kind === k), share1 = n ? Math.round(a.size / n * 100) : 0, share2 = measured.length ? Math.round(yes / measured.length * 100) : 0, gap = share1 - share2, book = new Book(s);
  const told = [
    <Text key="n" mark="calculator" title="What the numbers say" right={g.opinion ? undefined : g.grade ? GRADES[g.grade] : 'Not tested yet'}>{measured.length > 0 && <><p className="x-big"><b>{yes} of {measured.length}</b> {measured.length === 1 ? 'test' : 'tests'} passed</p><Steps n={yes} of={measured.length} tone="supports" no="contradicts" /></>}<p className="muted">{g.answer ?? (g.opinion ? 'An opinion that people share. We have not looked up numbers for it.' : 'Counted from our own news, by fixed rules.')}</p></Text>,
    <Text key="p" mark="person" title="What people say" right={n ? plural(n, 'person', 'people') : undefined}>{n > 0 && <><p className="x-big"><b>{a.size} of {n}</b> {n === 1 ? 'person agrees' : 'people agree'}</p><Steps n={a.size} of={n} tone="agree" no="disagree" /></>}<p className="muted">{n ? 'People we found in the news, not a poll. What people say never changes the grade.' : 'We found nobody notable who says it, or the opposite, clearly.'}</p></Text>,
    <Panel key="g"><Head mark="link" tone="link" title={n && measured.length ? 'The gap between them' : 'What would prove it wrong'} /><div className="x-prose">{n > 0 && measured.length > 0 ? <><Share label="People who agree" pct={share1} /><Share label="Tests the numbers pass" pct={share2} /><p>{Math.abs(gap) < 15 ? 'People and numbers say about the same.' : gap > 0 ? `People are ${gap > 35 ? 'far ' : ''}ahead of the numbers.` : `The numbers are ${gap < -35 ? 'far ' : ''}ahead of what people say.`}</p></> : <p>{g.wrong_if ?? c?.wrong_if ?? 'Not written down yet.'}</p>}</div></Panel>,
  ];
  const rows = g.parts.map((p, k): RowOf => { const f = p.facts.map(id => x.m.fact.get(id)!).filter(Boolean); return { id: `${k}`, cells: [{ t: 'text', v: p.asks, more: p.bar ? [`Passes if: ${lower(p.bar)}.`] : undefined }, { t: 'badge', v: GOT[p.got][0], mark: GOT[p.got][1], tone: GOT[p.got][2] }, { t: 'found', v: p.why ?? (f[0]?.text ?? '–'), all: [...(p.why ? [{ v: p.why, src: null }] : []), ...f.map(o => ({ v: o.text, src: source(o.src) }))] }] }; });
  const last = [
    (g.unlikely || g.wrong_if) && <Text key="u" mark="quote" title={g.unlikely ? 'Unlikely agreement' : 'What would prove it wrong'}><p>{g.unlikely ?? g.wrong_if}</p></Text>,
    also.size > 0 && <Panel key="a"><Head mark="belief" title="What these people also believe" right={also.size} /><Lines>{[...also].sort((p, q) => q[1] - p[1]).slice(0, 6).map(([k, m]) => <Line key={k} icon="belief" name={itemAt(s, k).name} href={go(s, itemAt(s, k))} right={plural(m, 'person', 'people')} />)}</Lines></Panel>,
    ideas.length > 0 && <Panel key="i" id="ideas"><Head mark="idea" title={of('idea').length ? 'Ideas based on this belief' : 'What it is linked to'} right={ideas.length} /><Lines>{[...of('idea'), ...of('topic'), ...of('belief')].map(j => <Line key={j.i.key} icon={j.i.icon} name={j.i.name} href={go(s, j.i)} right={j.links[0].back} />)}</Lines></Panel>,
  ].filter(Boolean);
  const used = factsIn(s, i.key, 'facts');
  return <><Bands rows={[
    <Row cols={[1, 1, 1]}>{told}</Row>,
    g.parts.length > 0 && <Wide><Head mark="calculator" title="The numbers behind the grade" note={g.parts.some(p => p.bar) ? 'What it takes to pass was set before the numbers were looked up' : 'Five fixed questions, answered from our own news and public numbers'} right={g.parts.length} /><Rows label="The numbers behind the grade" cols={[{ name: 'Question', w: 372 }, { name: 'Result', w: 160 }, { name: 'What we found', w: 644 }]} rows={rows} names={book.names} /></Wide>,
    a.size > 0 && <Holders s={s} belief={i.id} side="agree" />, b.size > 0 && <Holders s={s} belief={i.id} side="disagree" />,
  ]} /><Sides s={s} i={i} /><Bands rows={[
    used.length > 0 && <OtherFacts s={s} i={i} facts={used} title="Also counted" />,
    last.length > 0 && <Row cols={last.map(() => 1)}>{last}</Row>,
    linksOf(x, i.key, 'forecasts').length > 0 && <Row cols={[1]}><Panel id="forecasts"><Head mark="forecast" title="Forecasts by others that would change it" right={joined(s, linksOf(x, i.key, 'forecasts')).length} /><Cards cols={3}>{joined(s, linksOf(x, i.key, 'forecasts')).map(j => <LinkCard key={j.i.key} s={s} self={i} j={j} lines={3} />)}</Cards></Panel></Row>,
  ]} /></>;
}
const Share = ({ label, pct: v }: { label: string; pct: number }) => <div className="x-share"><span>{label}</span><b>{v}%</b><i><i style={{ width: `${v}%` }} /></i></div>;

function PersonPage({ s, i }: { s: Scope; i: Item }) {
  const { x } = s, p = x.profile.get(i.id), work = joined(s, linksOf(x, i.key, 'comp')).filter(j => j.i.kind !== 'quote'), at = p?.at ?? [], quotes = x.d.voices.quotes.filter(q => q.who === i.id).sort((a, b) => b.on.localeCompare(a.on)), src = p && source(p.src), me = nameOf(s, i);
  const beliefs = joined(s, linksOf(x, i.key, 'agree', 'disagree')), book = new Book(s), gains = quotes.some(q => q.gains === 'yes'), told = [
    p?.background?.length ? <Panel key="b"><Head mark="cap" title="Background" /><div className="x-prose">{p.background.map(b => <p key={b}>{b}</p>)}{src && <a className="x-src" href={src.url} target="_blank" rel="noopener noreferrer">{src.host}<Ico n="out" /></a>}</div></Panel> : null,
    work.length + at.length > 0 ? <Panel key="w" id="comp"><Head mark="company" title={titleOf(s, i, 'comp', work.flatMap(j => j.links))} right={work.length + at.length} /><Cards>{work.map(j => <LinkCard key={j.i.key} s={s} self={i} j={j} lines={3} />)}{at.map(a => <li key={a.name} className="x-card three"><Ico n="gov" /><span className="x-n">{a.name}</span><p>{a.about}</p><span className="x-leg"><span className="x-tie"><span className="x-say">{a.past ? 'used to be the workplace of' : 'workplace of'}</span><Chip dash i={{ icon: me.icon, name: me.name }} /></span></span></li>)}</Cards></Panel> : null,
    p?.stake ? <Text key="s" mark="calculator" title="Stands to gain" right={gains ? 'Yes' : undefined}><p>{p.stake}.</p>{beliefs.length > 0 && <span className="x-one wrap">{beliefs.slice(0, 3).map(j => <Chip key={j.i.key} i={nameOf(s, j.i)} />)}</span>}</Text> : null,
  ].filter(Boolean);
  const names = (k: string, side: 'agree' | 'disagree') => [...new Set(linksOf(x, k, side).map(l => l.to))].filter(o => o !== i.key).map(o => book.add(o));
  const rows = beliefs.map((j): RowOf => { const g = x.d.grades.find(o => o.id === j.i.id)!, n = g.parts.filter(o => o.got !== 'unknown').length, yes = g.parts.filter(o => o.got === 'yes').length, agrees = j.links.some(l => l.group === 'agree'); return { id: j.i.key, href: go(s, j.i), cells: [
    { t: 'name', k: book.add(j.i.key), about: j.i.full }, { t: 'badge', v: agrees ? 'Agrees' : 'Disagrees', mark: agrees ? 'supports' : 'contradicts', tone: agrees ? 'agree' : 'disagree' }, { t: 'text', v: g.grade ? `${GRADES[g.grade]}, ${yes} of ${n} tests passed` : 'No grade', soft: 1 }, { t: 'chips', v: names(j.i.key, 'agree') }, { t: 'chips', v: names(j.i.key, 'disagree') }] }; });
  const facts = factsIn(s, i.key, 'facts'), said = factsIn(s, i.key, 'forecasts'), calls = joined(s, linksOf(x, i.key, 'forecasts')).filter(j => j.i.kind === 'forecast').map(j => j.i);
  return <Bands rows={[
    told.length > 0 && <Row cols={told.map(() => 1)}>{told}</Row>,
    quotes.length > 0 && <Wide id="quotes"><Head mark="quote" title={`What ${i.name} said`} right={quotes.length} /><QuoteTable s={s} quotes={quotes} turned label={`What ${i.name} said`} /></Wide>,
    beliefs.length > 0 && <Wide id="agree"><Head mark="belief" title={linksOf(x, i.key, 'disagree').length ? `What ${i.name} thinks of our beliefs` : `Beliefs ${i.name} shares`} right={beliefs.length} /><Rows label="Beliefs" cols={[{ name: 'Belief', w: 310 }, { name: 'View', w: 130 }, { name: 'Grade from the numbers', w: 236, late: true }, { name: 'Who agrees', w: 250, late: true }, { name: 'Who disagrees', w: 250, late: true }]} rows={rows} names={book.names} /></Wide>,
    said.length + calls.length > 0 && <OtherFacts s={s} i={i} g="forecasts" facts={said} extra={calls} />,
    facts.length > 0 && <OtherFacts s={s} i={i} facts={facts} title={`News and facts about ${i.name}`} />,
    linksOf(x, i.key, 'dates').length > 0 && <Row cols={[1]}><DatesPanel s={s} i={i} /></Row>,
  ]} />;
}

/** A card for each thing one piece of news touches: what it does to it, what that is, and how much more is linked there. */
export function Touches({ s, i }: { s: Scope; i: Item }) {
  const { x } = s, fx = x.effects.get(i.id) ?? [], list = joined(s, linksOf(x, i.key)), title = (j: (typeof list)[number]) => {
    const e = fx.filter(o => o.on === j.i.key), l = j.links[0], up = (t: string) => t.replace(/^./, c => c.toUpperCase()), kind = j.i.word.toLowerCase();
    if (e.length && !['bull', 'bear', 'supports', 'contradicts'].includes(e[0].group)) return e.map((o, n) => (n ? lower(o.word) : o.word)).join(', ');
    return l.group === 'bull' || l.group === 'bear' ? `${up(l.say)} this ${kind}` : l.group === 'supports' || l.group === 'contradicts' ? `${up(l.say)} this ${kind}` : l.say === 'mentions' ? `${j.i.word} mentioned` : l.to.startsWith('cause:') ? 'Cause' : `${up(l.say)} this ${kind}`;
  };
  return <Bands rows={share(list, 4).map((row, n) => <Row key={n} cols={row.map(() => 1)}>{row.map(j => { const g = j.links[0].group, e = fx.find(o => o.on === j.i.key), n = linkCount(x, j.i.key), at = nameOf(s, j.i); return (
    <Panel key={j.i.key}><Head mark={e?.mark ?? (g === 'mentions' ? 'link' : GROUPS[g].mark)} tone={g === 'mentions' ? 'link' : g} title={title(j)} /><Card big icon={j.i.icon} name={j.i.name} about={j.i.about ?? (j.i.full !== j.i.name ? j.i.full : '')} href={at.href} foot={<><span>{plural(n, 'link')}</span><Ticks plain groups={[{ tone: 'plain', n: Math.min(n, 40) }]} /></>} /></Panel>); })}</Row>)} />;
}
/** The item a piece of news says the most about: the one it has an effect on, or else the one with the most links. The country it happened in comes last. */
export const mainOf = (s: Scope, i: Item) => { const e = s.x.effects.get(i.id)?.[0], l = linksOf(s.x, i.key).filter(o => !/^(cause|date):/.test(o.to)).sort((a, b) => +(itemAt(s, a.to).word === 'Country') - +(itemAt(s, b.to).word === 'Country') || linkCount(s.x, b.to) - linkCount(s.x, a.to))[0], k = e?.on ?? l?.to; return k ? itemAt(s, k) : null; };
export function MoreOn({ s, i, most = 8 }: { s: Scope; i: Item; most?: number }) {
  const m = mainOf(s, i), facts = m ? factsIn(s, m.key).filter(f => f.id !== i.id && !others(f)).sort((a, b) => b.on.localeCompare(a.on)) : [];
  if (!m || !facts.length) return null;
  return <div className="x-band"><Strip /><Wide><Head mark="news" title={`More on ${m.name}`} right={facts.length > most ? `All ${facts.length}` : facts.length} href={facts.length > most ? to(`facts?about=${m.key}`, s.theme) : undefined} /><FactTable s={s} facts={facts.slice(0, most)} label={`More on ${m.name}`} /></Wide></div>;
}

function ForecastPage({ s, i }: { s: Scope; i: Item }) {
  const { x } = s, c = x.d.calls.find(o => o.id === i.id)!, src = source(c.src), FOUND = { holds: ['Holds', 'supports', 'supports'], partly: ['Partly', 'changed', 'facts'], changed: ['Changed since', 'changed', 'facts'], unsupported: ['No proof', 'contradicts', 'contradicts'] } as const;
  return <><Bands rows={[
    <Row cols={[1, 1, 1]}>
      <Text mark="open" title="Our reading" right={LOOKS[c.standing]}><p>{c.why}</p>{src && <a className="x-src" href={src.url} target="_blank" rel="noopener noreferrer">{src.host}<Ico n="out" /></a>}</Text>
      <Text mark="supports" tone="supports" title="It comes true if"><p>{c.true_if}</p></Text><Text mark="contradicts" tone="contradicts" title="It fails if"><p>{c.false_if}</p></Text>
    </Row>]} /><Sides s={s} i={i} /><Bands rows={[
    c.checks.length + (c.cannot?.length ?? 0) > 0 && <Wide><Head mark="calculator" title="Claims inside it that we looked up" right={c.checks.length + (c.cannot?.length ?? 0)} /><Rows label="Claims inside it" names={new Book(s).names} cols={[{ name: 'What we found', w: 900 }, { name: 'Result', w: 276 }]} rows={[...c.checks.map((k): RowOf => ({ id: k.fact, href: go(s, `facts/${k.fact}`), cells: [{ t: 'text', v: k.how, src: source(x.m.fact.get(k.fact)?.src) }, { t: 'badge', v: FOUND[k.found][0], mark: FOUND[k.found][1], tone: FOUND[k.found][2] }] })), ...(c.cannot ?? []).map((v): RowOf => ({ id: v, cells: [{ t: 'text', v }, { t: 'badge', v: 'Nobody outside can check it', mark: 'open', tone: 'facts' }] }))]} /></Wide>,
    ...linkBands(s, i, ['ideas', 'comp']),
  ]} /></>;
}

function LeadPage({ s, i }: { s: Scope; i: Item }) {
  const l = s.x.m.lead.get(i.id)!, facts = factsIn(s, i.key, 'facts');
  return <><Bands rows={[(l.fresh || l.next) && <Row cols={l.fresh && l.next ? [1, 1] : [1]}>{l.fresh && <Text mark="news" title="Why it is new"><p>{l.fresh}</p></Text>}{l.next && <Text mark="date" title="What to look at next"><p>{l.next}</p></Text>}</Row>]} /><Sides s={s} i={i} /><Bands rows={[...linkBands(s, i, ['comp', 'ideas']), facts.length > 0 && <OtherFacts s={s} i={i} facts={facts} title="Also read for this lead" />]} /></>;
}

/** What all the news on one topic has in common. */
function Behind({ s, i }: { s: Scope; i: Item }) {
  const n = s.x.m.need.get(i.id);
  if (!n || n.causes.length + n.fields.length < 2) return null;
  const facts = n.events.map(e => s.x.m.fact.get(e.fact)).filter((f): f is Fact => !!f), of = (k: 'cause' | 'field') => { const by = new Map<string, number>(); facts.forEach(f => { const v = f[k]; if (v) by.set(v, (by.get(v) ?? 0) + 1); }); return [...by].sort((a, b) => b[1] - a[1]); }, cause = (c: string) => [...s.x.all.cause].find(o => o.name === c), causes = of('cause').filter(([c]) => cause(c)), fields = of('field');
  if (!causes.length && !fields.length) return null;
  return <div className="x-band"><Strip /><Row cols={causes.length && fields.length ? [1, 1] : [1]}>
    {causes.length > 0 && <Panel><Head mark="cause" title="What is behind this news" right={causes.length} /><Lines>{causes.map(([c, k]) => <Line key={c} icon="cause" name={c} href={to(cause(c)!.path, s.theme)} right={plural(k, 'news item')} />)}</Lines></Panel>}
    {fields.length > 0 && <Panel><Head mark="library" title="Fields it comes from" right={fields.length} /><dl className="x-dl plain">{fields.map(([c, k]) => <div key={c}><dt>{c}</dt><dd>{plural(k, 'news item')}</dd></div>)}</dl></Panel>}
  </Row></div>;
}

const KNOWN: Group[] = ['bull', 'bear', 'supports', 'contradicts', 'more', 'less', 'facts', 'agree', 'disagree', 'forecasts', 'quotes', 'dates'];
/** Every other kind: both sides, all facts, and then the links group by group. */
function Plain({ s, i }: { s: Scope; i: Item }) {
  const { x } = s, facts = factsIn(s, i.key, 'facts'), said = factsIn(s, i.key, 'forecasts'), calls = joined(s, linksOf(x, i.key, 'forecasts')).filter(j => j.i.kind === 'forecast').map(j => j.i), quotes = linksOf(x, i.key, 'quotes').map(l => x.d.voices.quotes.find(q => q.id === l.to.slice(6))!), dates = linksOf(x, i.key, 'dates');
  return <><Sides s={s} i={i} date /><Behind s={s} i={i} /><Bands rows={[
    facts.length > 0 && <OtherFacts s={s} i={i} facts={facts} />,
    ...linkBands(s, i, ORDER.filter(g => !KNOWN.includes(g))),
    ...market(s, i),
    said.length + calls.length > 0 && <OtherFacts s={s} i={i} g="forecasts" facts={said} extra={calls} />,
    quotes.length > 0 && <Wide id="quotes"><Head mark="quote" tone="quotes" title={`What people said about ${i.name}`} right={quotes.length} /><QuoteTable s={s} quotes={quotes} who label={`What people said about ${i.name}`} /></Wide>,
    dates.length > 0 && <Row cols={[1]}><DatesPanel s={s} i={i} /></Row>,
  ]} />{i.kind === 'date' && <MoreOn s={s} i={i} />}</>;
}

export function Page({ s, i }: { s: Scope; i: Item }) {
  switch (i.kind) {
    case 'idea': return <IdeaPage s={s} i={i} />;
    case 'belief': return <BeliefPage s={s} i={i} />;
    case 'person': return <PersonPage s={s} i={i} />;
    case 'fact': return <><Touches s={s} i={i} /><MoreOn s={s} i={i} /></>;
    case 'forecast': return <ForecastPage s={s} i={i} />;
    case 'lead': return <LeadPage s={s} i={i} />;
    default: return <Plain s={s} i={i} />;
  }
}
