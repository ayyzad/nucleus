/** Where everyone and everything stands on a belief: both sides next to each other, and tables of beliefs with both sides. */
import type { Grade } from '@/lib/desk/types';
import { GROUPS, maker, source, type Explore, type Item } from '@/lib/explore/model';
import { go, type Scope } from '@/lib/explore/scope';
import { gradeOf, holders, type Holder, type Side } from '@/lib/explore/sides';
import { Book, day, itemAt, linksCell, nameOf } from './build';
import { GRADES } from './Item';
import { Rows, type Cell, type RowOf } from './live';
import { Chip, Fx, Head, Panel, Row, Strip } from './parts';

const TITLE = { agree: 'Who and what agrees', disagree: 'Who and what conflicts' };
const GAIN = { yes: 'Stands to gain if right', no: '', unclear: 'Unclear if they gain from it' };
/** A forecast goes by the name of whoever made it. */
const speaker = (x: Explore, k: string) => { const c = k.startsWith('forecast:') ? x.d.calls.find(o => `forecast:${o.id}` === k) : undefined, by = c && maker(x, c.who); return by && x.item.has(by) ? by : k; };
/** One name with what it says. The reason, and what someone gains, show once the row is open. */
function rowOf(s: Scope, book: Book, h: Holder, n: number): RowOf {
  const { x } = s, i = h.k ? itemAt(s, h.k) : undefined, q = h.quotes?.[0], p = i?.kind === 'person' ? x.profile.get(i.id) : undefined;
  if (q && i) return { id: i.key, href: go(s, i), cells: [{ t: 'name', k: book.add(i.key), about: p?.role ?? i.about }, { t: 'text', v: `“${q.words}”`, more: [...h.quotes!.slice(1).map(o => `“${o.words}”`), q.where, q.gains === 'yes' && p?.stake ? `${GAIN.yes}: ${p.stake}` : GAIN[q.gains]].filter((v): v is string => !!v), day: q.on.length < 10 ? q.on : day(x, q.on), src: source(q.src) }] };
  if (!i) return { id: `says-${n}`, cells: [{ t: 'name', k: book.loose(h.by ?? 'Wall Street', h.by === 'Our research' ? 'library' : 'company') }, { t: 'text', v: h.says ?? '', more: h.why ? [h.why] : undefined, src: source(h.src) }] };
  const f = i.kind === 'fact' ? x.m.fact.get(i.id) : undefined, c = i.kind === 'forecast' ? x.d.calls.find(o => o.id === i.id) : undefined;
  return { id: i.key, href: go(s, i), cells: [{ t: 'name', k: book.add(speaker(x, i.key)), about: i.kind === 'fact' ? undefined : i.kind === 'forecast' ? 'Made this forecast' : i.word }, { t: 'text', v: i.full, more: h.why ? [h.why] : undefined, day: f ? day(x, f.on) : c ? `By ${day(x, c.by)}` : undefined, src: source(f?.src ?? c?.src ?? h.src) }] };
}
function Side({ s, side, list, of = list.length, title = TITLE[side], wide, all }: { s: Scope; side: Side; list: Holder[]; /** How many there are with those shown elsewhere. */ of?: number; title?: string; wide?: boolean; /** Where the rest is, if it is on another page. */ all?: string }) {
  const book = new Book(s), rows = list.map((h, n) => rowOf(s, book, h, n));
  return <><Head mark={GROUPS[side].mark} tone={side} title={title} right={of > list.length ? (all ? `All ${of}` : `${list.length} of ${of}`) : of} href={of > list.length ? all : undefined} /><Rows label={title} cols={[{ name: 'Who or what', w: wide ? 372 : 216 }, { name: 'What it says', w: wide ? 804 : 372 }]} rows={rows} names={book.names} /></>;
}
/** The two lists stay about as long as each other. What one of them has more of follows below, over the whole width. */
const LEAST = 8;
export function BothSides({ s, i, brief }: { s: Scope; i: Item; /** Leave the rest to the page of the item. */ brief?: boolean }) {
  const all = holders(s.x, i.id), a = all.filter(h => h.side === 'agree'), b = all.filter(h => h.side === 'disagree'), anchors = <><span id="supports" /><span id="contradicts" /></>;
  if (!all.length) return null;
  if (!a.length || !b.length) { const side = a.length ? 'agree' : 'disagree'; return <div className="x-band"><Strip /><Row cols={[1]}><Panel id={side} fill={false}>{anchors}<Side s={s} side={side} list={all} wide /></Panel></Row></div>; }
  const most = Math.max(LEAST, Math.min(a.length, b.length)), rest = a.length > most ? a.slice(most) : b.slice(most), more = a.length > most ? 'agree' : 'disagree', at = (side: Side) => (brief ? `${go(s, i, 'page')}#${side}` : undefined);
  return <>
    <div className="x-band"><Strip /><Row cols={[1, 1]}><Panel id="agree">{anchors}<Side s={s} side="agree" list={a.slice(0, most)} of={a.length} all={at('agree')} /></Panel><Panel id="disagree"><Side s={s} side="disagree" list={b.slice(0, most)} of={b.length} all={at('disagree')} /></Panel></Row></div>
    {!brief && rest.length > 0 && <div className="x-band"><Strip /><Row cols={[1]}><Panel fill={false}><Side s={s} side={more} list={rest} title={more === 'agree' ? 'Also agrees' : 'Also conflicts'} wide /></Panel></Row></div>}
  </>;
}
/** What the two sides disagree about, and what would settle it. */
export function Question({ s, g }: { s: Scope; g: Grade }) {
  const over = g.state === 'settled', by = g.settled_by && s.x.item.has(`fact:${g.settled_by}`) ? nameOf(s, `fact:${g.settled_by}`) : undefined;
  return <Row cols={g.settles ? [1, 1] : [1]}>
    <Panel><Head mark="open" title={over ? 'The question was' : 'The open question'} right={over ? 'Settled' : 'Still open'} /><div className="x-prose"><p>{g.question}</p></div></Panel>
    {g.settles && <Panel><Head mark={over ? 'supports' : 'date'} title={over ? 'What settled it' : 'What would settle it'} right={over && g.settled_on ? day(s.x, g.settled_on) : undefined} /><div className="x-prose"><p>{g.settles}</p>{over && by && <span className="x-one wrap"><Chip i={by} /></span>}</div></Panel>}
  </Row>;
}

const gradeWords = (g: Grade) => { const of = g.parts.filter(p => p.got !== 'unknown').length, yes = g.parts.filter(p => p.got === 'yes').length; return g.grade ? `${GRADES[g.grade]}, ${yes} of ${of}` : g.opinion ? 'No grade' : 'Not tested yet'; };
/** Everything on one side of a belief as badges, without the item whose page this is. */
const sideCell = (s: Scope, book: Book, k: string, side: Side, self?: string): Cell => ({ t: 'chips', v: [...new Set(holders(s.x, k.slice(k.indexOf(':') + 1)).filter(h => h.side === side && h.k && h.k !== self).map(h => speaker(s.x, h.k!)))].filter(o => o !== self).map(o => book.add(o)) });
/** `asks` puts the open question where the links are otherwise. */
export function BeliefTable({ s, items, asks }: { s: Scope; items: Item[]; asks?: boolean }) {
  const book = new Book(s), ask = asks && items.some(i => gradeOf(s.x, i).question);
  const rows = items.map((i): RowOf => { const g = gradeOf(s.x, i); return { id: i.key, href: go(s, i), cells: [
    { t: 'name', k: book.add(i.key), about: i.full }, { t: 'text', v: gradeWords(g), soft: 1 }, sideCell(s, book, i.key, 'agree'), sideCell(s, book, i.key, 'disagree'),
    ask ? { t: 'text', v: g.question ?? '', more: g.settles ? [`What would settle it: ${g.settles}`] : undefined } : linksCell(book, i.key, /^(person|fact|forecast):/)] }; });
  return <Rows label="Beliefs" cols={[{ name: 'Belief', w: 270 }, { name: 'Tests passed', w: 150 }, { name: 'Agrees', w: 220, late: true }, { name: 'Conflicts', w: 220, late: true }, { name: ask ? 'Open question' : 'Links', w: 316, late: true }]} rows={rows} names={book.names} />;
}
const VIEW = { agree: ['Agrees', 'supports', 'agree'], disagree: ['Conflicts', 'contradicts', 'disagree'], based: ['Based on it', 'supports', 'agree'] } as const;
/** The beliefs one item has a view on. */
export function StandTable({ s, i, list }: { s: Scope; i: Item; list: { k: string; view: Side | 'based' }[] }) {
  const book = new Book(s), rows = list.map(({ k, view }): RowOf => { const b = itemAt(s, k), g = gradeOf(s.x, b), [v, mark, tone] = VIEW[view]; return { id: k, href: go(s, b), cells: [
    { t: 'name', k: book.add(k), about: b.full }, { t: 'badge', v: i.kind === 'person' && view === 'disagree' ? 'Disagrees' : v, mark, tone }, { t: 'text', v: gradeWords(g), soft: 1, more: g.stand === 'contested' ? ['Contested'] : undefined }, sideCell(s, book, k, 'agree', i.key), sideCell(s, book, k, 'disagree', i.key)] }; });
  return <Rows label="Beliefs" cols={[{ name: 'Belief', w: 310 }, { name: 'View', w: 150 }, { name: 'Tests passed', w: 196, late: true }, { name: 'Also agrees', w: 260, late: true }, { name: 'Also conflicts', w: 260, late: true }]} rows={rows} names={book.names} />;
}
