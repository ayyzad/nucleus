/** The list of every kind of item, for all research or for one theme. Each opens in the same rows. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Fact } from '@/lib/desk/types';
import { hostOf } from '@/lib/desk/model';
import { homeOf, linkCount, LOOKS, maker, inTheme, linksOf, LISTS, others, siteSort, SITE_SORTS, slug, source, themeAt, type Group, type Item, type Kind } from '@/lib/explore/model';
import { go, to, type Scope } from '@/lib/explore/scope';
import { contested, gradeOf } from '@/lib/explore/sides';
import { Belongs } from './Belongs';
import { Book, day, factsIn, itemAt, linksCell, plural, pointOf, pointWords, siteOf } from './build';
import { IdeaTable, isNews, pressure, within } from './Home';
import { Rows, type Cell, type RowOf } from './live';
import { cx, Head, Ico, Panel } from './parts';
import { People } from './People';
import { PlaceMap } from './PlaceMap';
import { BeliefTable } from './Stand';
import { FactTable, ItemTable, PeopleTable } from './tables';
import { Themes } from './Themes';

type Query = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const big = (n: number) => n.toLocaleString('en-US');
const nameCell = (s: Scope, book: Book, i: Item, about?: string): Cell => ({ t: 'name', k: book.add(i.key), about, tag: i.ticker, src: siteOf(s, i) });

/** Topics with what the news does to them, right behind what they are. */
function TopicTable({ s, items }: { s: Scope; items: Item[] }) {
  const book = new Book(s), rows = items.map((i): RowOf => ({ id: i.key, href: go(s, i), cells: [nameCell(s, book, i), { t: 'text', v: i.about ?? '', soft: 1 }, news(s, i.id), linksCell(book, i.key)] }));
  return <Rows label="Topics" cols={[{ name: 'Name', w: 290 }, { name: 'What it is', w: 366, late: true }, { name: 'What the news does to it', w: 204 }, { name: 'Links', w: 316, late: true }]} rows={rows} names={book.names} />;
}
function news(s: Scope, id: string): Cell {
  const n = s.x.m.need.get(id), p = n && pressure(n);
  if (!p?.all) return { t: 'text', v: '' };
  return p.more === p.less ? { t: 'badge', v: 'Both ways', mark: 'open', tone: 'facts', more: `${p.more} and ${p.less} news items` } : p.more > p.less ? { t: 'badge', v: 'More pressure', mark: 'more', tone: 'more', more: `${p.more} of ${plural(p.all, 'news item')}` } : { t: 'badge', v: 'Less pressure', mark: 'less', tone: 'less', more: `${p.less} of ${plural(p.all, 'news item')}` };
}
function SignalTable({ s, items }: { s: Scope; items: Item[] }) {
  const book = new Book(s), rows = items.map((i): RowOf => {
    const n = s.x.m.need.get(i.id)!, p = pressure(n), topic = itemAt(s, `topic:${i.id}`) ?? i, causes = n.causes.map(c => `cause:${slug(c)}`).filter(k => s.x.item.has(k));
    return { id: i.key, href: go(s, i), cells: [{ t: 'name', k: book.add(i.key), about: n.note ?? topic.about }, { ...news(s, i.id), more: undefined } as Cell, { t: 'text', v: p.more >= p.less ? `${p.more} of ${p.all}` : `${p.less} of ${p.all}`, soft: 1 }, { t: 'chips', v: causes.map(k => book.add(k)) }, linksCell(book, topic.key)] };
  });
  return <Rows label="Signals" cols={[{ name: 'Topic', w: 290 }, { name: 'News points to', w: 180 }, { name: 'News items', w: 150, late: true }, { name: 'Causes', w: 240, late: true }, { name: 'Links', w: 316, late: true }]} rows={rows} names={book.names} />;
}
function GovTable({ s, items }: { s: Scope; items: Item[] }) {
  const book = new Book(s), rows = items.map((i): RowOf => ({ id: i.key, href: go(s, i), cells: [nameCell(s, book, i), { t: 'text', v: i.word, soft: 1 }, { t: 'text', v: i.about ?? '', soft: 1 }, linksCell(book, i.key)] }));
  return <Rows label="Government" cols={[{ name: 'Name', w: 300 }, { name: 'Kind', w: 194 }, { name: 'What it is', w: 366, late: true }, { name: 'Links', w: 316, late: true }]} rows={rows} names={book.names} />;
}
function PlaceTable({ s, items }: { s: Scope; items: Item[] }) {
  const book = new Book(s), rows = items.map((i): RowOf => ({ id: i.key, href: go(s, i), cells: [nameCell(s, book, i), { t: 'text', v: i.word, soft: 1 }, { t: 'text', v: i.about ?? '', soft: 1, more: pointOf(s, i) ? [pointWords(pointOf(s, i)!)] : undefined }, linksCell(book, i.key)] }));
  return <Rows label="Places" cols={[{ name: 'Name', w: 290 }, { name: 'Kind', w: 204 }, { name: 'What it is', w: 366, late: true }, { name: 'Links', w: 316, late: true }]} rows={rows} names={book.names} />;
}
function DateTable({ s, items }: { s: Scope; items: Item[] }) {
  const book = new Book(s), rows = items.map((i): RowOf => { const d = s.x.dated.get(i.key)!, src = source(d.src); return { id: i.key, href: go(s, i), cells: [
    { t: 'name', k: book.add(i.key), about: i.full !== i.name ? i.full : undefined, src }, { t: 'text', v: day(s.x, i.on!), soft: 1, more: d.guess ? ['Our estimate'] : undefined }, { t: 'links', of: [book.links(i.key)], own: 1 }] }; });
  return <Rows label="Dates" cols={[{ name: 'What happens', w: 560 }, { name: 'Day', w: 200 }, { name: 'Links', w: 416, late: true }]} rows={rows} names={book.names} />;
}
function ForecastTable({ s, items }: { s: Scope; items: Item[] }) {
  const book = new Book(s), rows = items.map((i): RowOf => { const c = s.x.d.calls.find(o => o.id === i.id)!, n = (g: Group) => linksOf(s.x, i.key, g).length, by = maker(s.x, c.who), src = c.src[0]; return { id: i.key, href: go(s, i), cells: [
    { t: 'text', v: i.full, src: src && { url: src.url, host: hostOf(src.url) } }, { t: 'chips', v: s.x.item.has(by) ? [book.add(by)] : [] }, { t: 'text', v: day(s.x, c.by), soft: 1 }, { t: 'mark', mark: 'supports', tone: 'supports', n: n('supports') }, { t: 'mark', mark: 'contradicts', tone: 'contradicts', n: n('contradicts') }, { t: 'text', v: LOOKS[c.standing], soft: 1 }] }; });
  return <Rows label="Forecasts" cols={[{ name: 'What should happen', w: 396 }, { name: 'Who says it', w: 196 }, { name: 'By', w: 144 }, { name: 'Supports', w: 110 }, { name: 'Contradicts', w: 130 }, { name: 'Our reading', w: 200, late: true }]} rows={rows} names={book.names} />;
}

/* ---------- Which of them, and how many at once ---------- */
export interface Tab { id: string; label: string; n: number; href: string; on: boolean }
/** Parts of a list, side by side. The one that is open is filled in. */
export const Tabs = ({ tabs, label }: { tabs: Tab[]; label: string }) => <nav className="x-tabs" aria-label={label}>{tabs.map(t => <Link key={t.id} href={t.href} scroll={false} aria-current={t.on ? 'true' : undefined} className={cx(!t.n && 'none')}>{t.label}<span>{big(t.n)}</span></Link>)}</nav>;

/** The parts that hold something, or none at all where there is only one: it would say the same as "All". */
export const choice = (tabs: Tab[]) => { const some = tabs.filter(t => t.n || t.on); return some.length > 2 || some.some(t => t.on && t.id !== 'all') ? some : []; };

const PAGE = 60;
const TYPES: [string, string, (f: Fact) => boolean][] = [['news', 'News', f => f.kind === 'event' && !others(f)], ['facts', 'Facts', f => f.kind === 'fact' && !others(f)], ['market', 'What investors expect', f => f.kind === 'market' && !others(f)], ['forecasts', 'Forecasts by others', f => others(f)]];
/** News and facts, all of them or only those about one thing. */
function Facts({ s, q }: { s: Scope; q: Query }) {
  const { x } = s, about = x.item.get(one(q.about) ?? ''), cause = x.item.get(`cause:${one(q.cause) ?? ''}`), self = about ?? cause, keep = new URLSearchParams(about ? { about: about.key } : cause ? { cause: cause.id } : {});
  const all = (self ? factsIn(s, self.key) : within(s, 'fact').map(i => x.m.fact.get(i.id)!)), type = TYPES.find(t => t[0] === one(q.type)), href = (t?: string, show?: number) => { const p = new URLSearchParams(keep); if (t) p.set('type', t); if (show) p.set('show', `${show}`); return to(`facts${p.size ? `?${p}` : ''}`, s.theme); };
  // news has the day it happened, the rest only the day we looked, so news comes first
  const list = (type ? all.filter(type[2]) : [...all]).sort((a, b) => +isNews(s, itemAt(s, `fact:${b.id}`)) - +isNews(s, itemAt(s, `fact:${a.id}`)) || b.on.localeCompare(a.on)), show = Math.max(PAGE, Math.min(2000, Number(one(q.show)) || PAGE)), where = themeAt(s.x, s.theme)?.name;
  const tabs: Tab[] = [{ id: 'all', label: 'All', n: all.length, href: href(), on: !type }, ...TYPES.map(([id, label, is]) => ({ id, label, n: all.filter(is).length, href: href(id), on: type?.[0] === id }))];
  const parts = choice(tabs), order = type?.[0] === 'news' || !parts.length && tabs[1].n ? 'Newest first' : type ? 'Last checked first' : 'News first';
  return (
    <Frame kind="fact" title={`News and facts${where ? ` in ${where}` : ''}`} right={`${order}, all ${big(list.length)}`} tabs={parts.length ? <Tabs tabs={parts} label="Which ones" /> : undefined}
      only={self && { s, i: self, word: cause ? 'Cause' : 'News and facts about', says: cause ? `${big(all.length)} ${all.length === 1 ? 'piece of news has' : 'pieces of news have'} this cause. ${order}` : `${plural(all.length, 'news item or fact', 'news items and facts')}. ${order}`, out: cause ? { label: 'All news and facts', href: to('facts', s.theme) } : undefined }}>
      {list.length ? <FactTable s={s} label="News and facts" facts={list.slice(0, show)} self={self?.key} /> : <None text="Nothing here yet." all={{ label: 'All news and facts', href: to('facts') }} />}
      {list.length > show && <Link className="x-show" href={href(type?.[0], show + PAGE)} scroll={false}>Show {Math.min(PAGE, list.length - show)} more of {big(list.length - show)}</Link>}
    </Frame>
  );
}
function Dates({ s, q }: { s: Scope; q: Query }) {
  const next = within(s, 'date'), past = [...s.x.dated.keys()].map(k => itemAt(s, k)).filter(i => inTheme(i, s.theme) && !next.includes(i)).sort((a, b) => b.on!.localeCompare(a.on!)), over = one(q.when) === 'past' && past.length > 0;
  const tabs: Tab[] = [{ id: 'next', label: 'Coming', n: next.length, href: to('dates', s.theme), on: !over }, { id: 'past', label: 'Over', n: past.length, href: to('dates?when=past', s.theme), on: over }], list = over ? past : next;
  return <Frame kind="date" title={titleOf(s, 'date')} note={over ? undefined : 'Coming days when something is decided or published'} right={`${over ? 'Latest' : 'Next'} first, all ${list.length}`} tabs={past.length ? <Tabs tabs={tabs} label="Which ones" /> : undefined}>{list.length ? <DateTable s={s} items={list} /> : <None text="No date ahead." all={{ label: 'All dates', href: to('dates') }} />}</Frame>;
}

/** All beliefs, those that most agree with, and those where the two sides are close. The parts show once we know where each one stands. */
function Beliefs({ s, q }: { s: Scope; q: Query }) {
  const items = within(s, 'belief'), of = { agreed: items.filter(i => gradeOf(s.x, i).stand === 'agreed'), contested: contested(s.x, items).map(c => c.i) }, asked = one(q.type), open = asked === 'agreed' || asked === 'contested' ? asked : undefined, list = open ? of[open] : items;
  const tabs = ([[undefined, 'All', items], ['agreed', 'Mostly agreed', of.agreed], ['contested', 'Contested', of.contested]] as const).map(([id, label, l]): Tab => ({ id: id ?? 'all', label, n: l.length, href: to(`beliefs${id ? `?type=${id}` : ''}`, s.theme), on: open === id })), known = of.agreed.length + of.contested.length > 0;
  return <Frame kind="belief" title={titleOf(s, 'belief')} note={open === 'contested' ? 'There are arguments on both sides. Our own beliefs come first' : NOTES.belief} right={`${open === 'contested' ? 'Our own first' : 'Most linked first'}, all ${list.length}`} tabs={known || open ? <Tabs tabs={tabs} label="Which ones" /> : undefined}>{list.length ? <BeliefTable s={s} items={list} asks={open === 'contested'} /> : <None text="No beliefs here yet." all={{ label: 'All beliefs', href: to('beliefs') }} />}</Frame>;
}
/** Mines, plants and ports first. Cities have a part of their own, or they would hide the rest. */
function Places({ s, q }: { s: Scope; q: Query }) {
  const items = within(s, 'place'), of = new Map(SITE_SORTS.map(({ id }) => [id as string, items.filter(i => siteSort(s.x, i) === id)])), sites = items.filter(i => !of.get('cities')!.includes(i)), asked = one(q.type) ?? '', open = of.get(asked)?.length ? asked : sites.length ? '' : 'cities', list = open ? of.get(open)! : sites, href = (t?: string) => to(`places${t ? `?type=${t}` : ''}`, s.theme);
  const { cities, ...rest } = Object.fromEntries(SITE_SORTS.map(({ id, label }) => [id, { id, label, n: of.get(id)!.length, href: href(id), on: open === id } as Tab])), tabs = [{ id: 'all', label: 'All sites', n: sites.length, href: href(), on: !open }, ...Object.values(rest), cities].filter(t => t.n);
  return <Frame kind="place" title={titleOf(s, 'place')} note={open === 'cities' ? 'Where companies and public agencies have their main office' : NOTES.place} right={`Most linked first, all ${list.length}`} tabs={tabs.length > 2 ? <Tabs tabs={tabs} label="Which ones" /> : undefined}>{list.length ? <><PlaceMap key={open} places={list.flatMap(i => { const p = pointOf(s, i); return p ? [{ ...p, key: i.key, name: i.name, word: i.word, about: i.about, href: go(s, i), n: linkCount(s.x, i.key) }] : []; })} missing={list.filter(i => !pointOf(s, i)).length} /><PlaceTable s={s} items={list} /></> : <None text="No places here yet." all={{ label: 'All places', href: to('places') }} />}</Frame>;
}

const titleOf = (s: Scope, kind: Kind) => { const t = themeAt(s.x, s.theme), l = LISTS.find(o => o.kind === kind)!; return `${kind === 'forecast' ? 'Forecasts by others' : l.label}${t ? ` in ${t.name}` : ''}`; };
export const None = ({ text, all }: { text: string; all: { label: string; href: string } }) => <><div className="x-prose"><p>{text}</p><p><Link className="x-more" href={all.href}>{all.label}</Link></p></div></>;
/** What a list is narrowed down to. Its name is then the title of the page. */
export interface Only { s: Scope; i: Item; word: string; says: string; /** The way out. Left out, it is the page of the item itself. */ out?: { label: string; href: string } }
export function Frame({ kind, title, note, right, tabs, only, children }: { /** Left out for a list that is not one of our own kinds. */ kind?: Kind; title: string; note?: string; right: string; tabs?: ReactNode; only?: Only; children: ReactNode }) {
  const out = only && (only.out ?? { label: 'Open its page', href: go(only.s, only.i) });
  return (
    <div className="x-grid" data-kind={kind}><Panel>
      {only && out ? <><Belongs to={homeOf(only.s.x, only.i)} /><div className="x-kind"><Ico n={only.i.icon} /><span>{only.word}</span><span className="x-side"><Link className="x-more" href={out.href}>{out.label}</Link></span></div><div className="x-title"><h1>{only.i.name}</h1><p>{only.says}</p></div></> : <Head top mark={LISTS.find(l => l.kind === kind)?.icon ?? 'fact'} title={title} note={note} right={right} />}
      {tabs && <div className="x-tabs-at">{tabs}</div>}{children}
    </Panel></div>
  );
}

const NOTES: Partial<Record<Kind, string>> = { idea: 'The case for one stock, with what speaks for it and what speaks against it', belief: 'Views of the future that people share or dispute. Our numbers decide the grade, never what people say', topic: 'Things we follow because business depends on them', signal: 'What all the news on one topic adds up to', forecast: 'What others expect by a certain day. Not our view', gov: 'Countries, public agencies, programs and laws', place: 'Mines, plants, ports and other sites that companies and countries depend on' };
export function List({ s, kind, q }: { s: Scope; kind: Kind; q: Query }) {
  if (kind === 'theme') return <Themes s={s} />;
  if (kind === 'fact') return <Facts s={s} q={q} />;
  if (kind === 'date') return <Dates s={s} q={q} />;
  if (kind === 'place') return <Places s={s} q={q} />;
  if (kind === 'belief') return <Beliefs s={s} q={q} />;
  if (kind === 'person' && !s.theme) return <People s={s} />;
  const items = within(s, kind), label = LISTS.find(l => l.kind === kind)!.label;
  const order = kind === 'signal' ? 'Most pressure first' : 'Most linked first';
  const table = { idea: () => <IdeaTable s={s} items={items} wide />, company: () => <ItemTable s={s} items={items} label="Companies" about="What the company does" />, topic: () => <TopicTable s={s} items={items} />, signal: () => <SignalTable s={s} items={items} />, gov: () => <GovTable s={s} items={items} />, person: () => <PeopleTable s={s} items={items} />, forecast: () => <ForecastTable s={s} items={items} /> }[kind as 'idea'];
  return <Frame kind={kind} title={titleOf(s, kind)} note={NOTES[kind]} right={`${order}, all ${items.length}`}>{items.length && table ? table() : <None text={`No ${label.toLowerCase()} here yet.`} all={{ label: `All ${label.toLowerCase()}`, href: to(LISTS.find(l => l.kind === kind)!.path) }} />}</Frame>;
}
