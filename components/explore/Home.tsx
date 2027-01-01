/** The first screen, and the same screen for one theme: how much there is of everything, what is linked the most, and what is new. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Need } from '@/lib/desk/types';
import { ROWS, type Box } from '@/lib/explore/fit';
import { inTheme, isCity, keyOf, linkCount, linksOf, LISTS, second, themeAt, type Group, type Item, type Kind } from '@/lib/explore/model';
import { go, to, type Scope } from '@/lib/explore/scope';
import { contested } from '@/lib/explore/sides';
import { Book, day, itemAt, linksCell, linkWord, lower, plural } from './build';
import { Counts, Hero, sidesOf, type Box as Fact } from './Item';
import { Rows, type RowOf } from './live';
import { MapView } from './MapView';
import { Bands, share, Wide } from './Page';
import { Head, Line, Lines, Panel, Row, Ticks } from './parts';
import { FactTable, LeadsTable, NameTable } from './tables';

/** All items of a kind in the open theme. */
export const within = (s: Scope, kind: Kind) => s.x.all[kind].filter(i => inTheme(i, s.theme));
export const listOf = (s: Scope, kind: Kind) => to(LISTS.find(l => l.kind === kind)!.path, s.theme);
export const total = (s: Scope) => LISTS.filter(l => l.kind !== 'theme').reduce((n, l) => n + within(s, l.kind).length, 0);
const big = (n: number) => n.toLocaleString('en-US');
const all = (s: Scope, kind: Kind, shown: number) => { const n = within(s, kind).length; return n > shown ? { right: `All ${big(n)}`, href: listOf(s, kind) } : { right: n }; };

/** How many news items push a topic one way, and how many the other. */
export const pressure = (n: Need) => { const more = n.events.filter(e => e.way === 'presses').length; return { more, less: n.events.length - more, all: n.events.length }; };
/** Topics that most of the news pushes the same way, those with the most news first. */
export function pushed(s: Scope, way: 'pressed' | 'eased') {
  return within(s, 'signal').map(i => ({ i, n: s.x.m.need.get(i.id)! })).filter(o => o.n.way === way && o.n.events.length).map(o => { const p = pressure(o.n), got = way === 'pressed' ? p.more : p.less; return { i: itemAt(s, `topic:${o.i.id}`), got, right: got === p.all ? plural(got, 'news item') : `${got} of ${plural(p.all, 'news item')}` }; }).sort((a, b) => b.got - a.got);
}
/** News is what happened. Everything else is what we found when we looked something up. */
export const isNews = (s: Scope, i: Item) => s.x.m.fact.get(i.id)!.kind === 'event';

/** The ways from the open theme to something to invest in. */
const leadsOf = (s: Scope) => s.x.d.themes.find(t => t.id === s.theme)?.leads_to ?? [];
/** Next date and latest news: the two things that change from one day to the next. */
function latest(s: Scope): Fact[] {
  const d = within(s, 'date')[0], f = within(s, 'fact').find(i => isNews(s, i)), out: Fact[] = [];
  if (d) out.push({ icon: 'date', label: `Next date, ${day(s.x, d.on!)}`, value: d.name, href: go(s, d) });
  if (f) out.push({ icon: 'news', label: `Latest news, ${day(s.x, f.on!)}`, value: f.name, href: go(s, f) });
  const l = leadsOf(s)[0], i = l && itemAt(s, keyOf(s.x.m, l.thing));
  if (i && out.length < 2) out.unshift({ icon: 'idea', label: 'Where it leads first', value: `${i.name}, ${lower(l.how[0])}`, href: go(s, i) });
  return out;
}
/** Everything there is, by kind. Each number opens its list. */
export function Kinds({ s, read = 0 }: { s: Scope; /** How many facts from articles. */ read?: number }) {
  const ks = LISTS.filter(l => l.kind !== 'theme' && l.kind !== 'forecast').map(l => ({ icon: l.icon, label: l.kind === 'fact' ? 'Facts' : l.label, all: within(s, l.kind).length, href: listOf(s, l.kind) }));
  const list = [...ks, { icon: 'fact' as const, label: 'In articles', all: read, href: to('articles', s.theme) }].filter(k => k.all), half = Math.ceil(list.length / 2);
  return <Counts list={(list.length > 4 ? list.slice(0, half).flatMap((k, n) => [k, list[n + half]]).filter(Boolean) : list).map(({ all, ...k }) => ({ ...k, n: big(all) }))} />;
}

/** The item of each kind with the most links. */
function Most({ s, kinds }: { s: Scope; kinds: Kind[] }) {
  const top = kinds.map(k => within(s, k).find(i => !isCity(s.x, i))).filter(i => !!i).slice(0, 4);
  return top.length < 2 ? null : <Row cols={top.map(() => 1)}>{top.map(i => <Panel key={i.key} fill={false}><Head mark={i.icon} title={`Most linked ${i.kind === 'place' ? 'place' : i.word.toLowerCase()}`} /><div className="x-most"><Link href={go(s, i)} prefetch={false}>{i.name}</Link><span>{linkWord(s, i.key)}</span><Ticks plain groups={[{ tone: 'plain', n: linkCount(s.x, i.key) }]} /></div></Panel>)}</Row>;
}
type ListProps = { mark: Parameters<typeof Head>[0]['mark']; tone?: Group | 'link'; title: string; note?: string; right: ReactNode; href?: string; rows: { i: Item; right: ReactNode }[] };
const ListPanel = ({ s, rows, ...head }: ListProps & { s: Scope }) => <Panel><Head {...head} /><Lines>{rows.map(({ i, right }) => <Line key={i.key} icon={i.icon} name={i.name} href={go(s, i)} right={right} />)}</Lines></Panel>;
const counted = (s: Scope, items: Item[]) => items.map(i => ({ i, right: linkWord(s, i.key) }));

const FIVE = 5, SEVEN = 7;
/** Lists beside each other. One that is empty is left out, and the others take its place. */
const side = (s: Scope, lists: (ListProps | false)[]): ReactNode[] => share(lists.filter((l): l is ListProps => !!l && l.rows.length > 0), 3).map(row => <Row key={row[0].title} cols={row.map(() => 1)}>{row.map(l => <ListPanel key={l.title} s={s} {...l} />)}</Row>);
const pressing = (s: Scope): ListProps[] => (['pressed', 'eased'] as const).map(way => { const rows = pushed(s, way), up = way === 'pressed'; return { mark: up ? 'more' : 'less', tone: up ? 'more' : 'less', title: up ? 'Topics under pressure' : 'Topics easing', note: up ? 'News points to a shortage, more demand or more risk' : 'News points to more supply, less demand or less risk', right: rows.length > FIVE ? `All ${rows.length}` : rows.length, href: rows.length > FIVE ? listOf(s, 'signal') : undefined, rows: rows.slice(0, FIVE) }; });
const dates = (s: Scope): ListProps => ({ mark: 'date', title: 'Dates', note: 'Coming days when something is decided or published', ...all(s, 'date', FIVE), rows: within(s, 'date').slice(0, FIVE).map(i => ({ i, right: day(s.x, i.on!) })) });
const forecasts = (s: Scope): ListProps => ({ mark: 'forecast', title: 'Forecasts by others', note: 'What others expect by a certain day. Not our view', ...all(s, 'forecast', FIVE), rows: within(s, 'forecast').slice(0, FIVE).map(i => { const n = (g: Group) => linksOf(s.x, i.key, g).length, a = n('supports'), b = n('contradicts'); return { i, right: `${a} ${a === 1 ? 'supports' : 'support'}, ${b} ${b === 1 ? 'contradicts' : 'contradict'}` }; }) });
const beliefs = (s: Scope): ListProps => ({ mark: 'belief', title: 'Beliefs', note: 'Views of the future that people share or dispute', ...all(s, 'belief', FIVE), rows: counted(s, within(s, 'belief').slice(0, FIVE)) });
const disputed = (s: Scope): ListProps => { const list = contested(s.x, within(s, 'belief')); return { mark: 'contradicts', tone: 'disagree', title: 'Contested beliefs', note: 'There are arguments on both sides', right: list.length > FIVE ? `All ${list.length}` : list.length, href: list.length > FIVE ? to('beliefs?type=contested', s.theme) : undefined, rows: list.slice(0, FIVE).map(c => ({ i: c.i, right: sidesOf(c.agree, c.disagree) })) }; };

function News({ s, n }: { s: Scope; n: number }) {
  const list = within(s, 'fact'), news = list.filter(i => isNews(s, i)), show = news.length ? news : list;
  if (!show.length) return null;
  return <Wide><Head mark="news" title={news.length ? 'Latest news' : 'What we know'} right={`Newest first, all ${big(show.length)}`} href={to(news.length ? 'facts?type=news' : 'facts', s.theme)} /><FactTable s={s} label="Latest news" facts={show.slice(0, n).map(i => s.x.m.fact.get(i.id)!)} /></Wide>;
}
/** Ideas with how much speaks for the stock and how much against it. */
export function IdeaTable({ s, items, wide }: { s: Scope; items: Item[]; /** Room for the links as well. */ wide?: boolean }) {
  const book = new Book(s), rows = items.map((i): RowOf => { const co = linksOf(s.x, i.key, 'comp')[0], n = (g: Group) => linksOf(s.x, i.key, g).length; return { id: i.key, href: go(s, i), cells: [
    { t: 'name', k: book.add(i.key), about: i.about }, { t: 'chips', v: co ? [book.add(co.to)] : [] }, ...(co ? [{ t: 'mark' as const, mark: 'bull' as const, tone: 'bull' as const, n: n('bull') }, { t: 'mark' as const, mark: 'bear' as const, tone: 'bear' as const, n: n('bear') }] : [{ t: 'text' as const, v: '' }, { t: 'text' as const, v: '' }]), wide ? linksCell(book, i.key, /^company:/) : { t: 'num', v: linkCount(s.x, i.key) }] }; });
  return <Rows label="Ideas" cols={wide ? [{ name: 'Name', w: 400 }, { name: 'Company', w: 220 }, { name: 'Bullish', w: 90 }, { name: 'Bearish', w: 90 }, { name: 'Links', w: 376, late: true }] : [{ name: 'Name', w: 284 }, { name: 'Company', w: 208 }, { name: 'Bullish', w: 90 }, { name: 'Bearish', w: 90 }, { name: 'Links', w: 112, right: true, late: true }]} rows={rows} names={book.names} />;
}
function CompanyTable({ s, items }: { s: Scope; items: Item[] }) {
  const book = new Book(s), rows = items.map((i): RowOf => ({ id: i.key, href: go(s, i), cells: [{ t: 'name', k: book.add(i.key), tag: i.ticker }, { t: 'text', v: i.about ?? '', soft: 1 }, { t: 'num', v: linkCount(s.x, i.key) }] }));
  return <Rows label="Companies" cols={[{ name: 'Name', w: 260 }, { name: 'What the company does', w: 424, late: true }, { name: 'Links', w: 100, right: true }]} rows={rows} names={book.names} />;
}

/** A theme that grew out of the data by itself says since when it is here and why. */
const grown = (s: Scope) => { const t = s.x.d.themes.find(o => o.id === s.theme); return t?.since ? [`Here since ${day(s.x, t.since)}.`, t.why].filter(Boolean).join(' ') : undefined; };

export function Home({ s, found }: { s: Scope; /** What articles say about it. */ found?: { n: number; panel: ReactNode } }) {
  const t = themeAt(s.x, s.theme), count = `${big(total(s))} items`, title = t?.name ?? 'All research', about = t ? t.about : 'Every idea, company, topic and piece of news here, and how they are linked';
  if (s.view === 'map') return <div className="x-grid" data-kind={t ? 'theme' : 'all'}><MapView center={{ icon: 'theme', word: t ? 'Theme' : 'All themes', right: count, name: title, about }} {...around(s)} second={second(s.x, s.theme)} /></div>;
  const top = <Hero icon="theme" word={t ? 'Theme' : 'All themes'} side={`Updated ${day(s.x, s.x.m.asOf)}`} title={title} about={about} why={grown(s)} boxes={latest(s)} sum={count}><Kinds s={s} read={found?.n} /></Hero>;
  if (!t) {
    const ideas = within(s, 'idea').slice(0, SEVEN), companies = within(s, 'company').slice(0, SEVEN);
    return <div className="x-grid" data-kind="all">{top}<Bands rows={[
      Most({ s, kinds: ['topic', 'company', 'idea', 'place', 'gov', 'belief'] }), News({ s, n: SEVEN }), ...side(s, [...pressing(s), dates(s)]),
      ideas.length + companies.length > 0 && <Row cols={ideas.length && companies.length ? [2, 1] : [1]}>
        {ideas.length > 0 && <Panel><Head mark="idea" title="Ideas" {...all(s, 'idea', SEVEN)} /><IdeaTable s={s} items={ideas} /></Panel>}
        {companies.length > 0 && <Panel><Head mark="company" title="Companies" {...all(s, 'company', SEVEN)} /><NameTable s={s} label="Companies" items={companies} /></Panel>}
      </Row>,
      ...side(s, [beliefs(s), disputed(s), forecasts(s)]),
    ]} /></div>;
  }
  const leads = leadsOf(s), near = (['idea', 'belief', 'topic'] as const).map(k => within(s, k)), most = [...near[0].slice(0, 3), ...near[1].slice(0, 2)], mixed = [...most, ...near[2].slice(0, SEVEN - most.length)], companies = within(s, 'company').slice(0, SEVEN - 1);
  const gov = within(s, 'gov'), who = within(s, 'person'), people = [...gov, ...who].sort((a, b) => linkCount(s.x, b.key) - linkCount(s.x, a.key)), places = within(s, 'place');
  // the longest first, so that lists of about the same length stand beside each other
  const lists: (ListProps | false)[] = [...pressing(s), near[1].length > 2 && beliefs(s), disputed(s), { mark: gov.length ? 'gov' : 'person', title: !who.length ? 'Government' : gov.length ? 'Government and people' : 'People', note: gov.length ? 'Who decides, who pays and who leads' : 'Leaders, founders, officials and researchers', right: people.length, rows: counted(s, people.slice(0, FIVE)) }, { mark: 'place', title: 'Places', note: 'Plants, campuses and sites', ...all(s, 'place', FIVE), rows: counted(s, places.slice(0, FIVE)) }, dates(s), forecasts(s)];
  return <div className="x-grid" data-kind="theme">{top}<Bands rows={[
    leads.length > 0 && <Wide><Head mark="idea" title="Where it leads" note="What people buy that this touches, who sells it, and our idea" right={leads.length} /><LeadsTable s={s} leads={leads} /></Wide>,
    Most({ s, kinds: ['company', 'idea', 'topic', 'gov', 'belief', 'place', 'person'] }),
    companies.length + mixed.length > 0 && <Row cols={companies.length && mixed.length ? [2, 1] : [1]}>{companies.length > 0 && <Panel><Head mark="company" title="Companies" {...all(s, 'company', SEVEN - 1)} /><CompanyTable s={s} items={companies} /></Panel>}{mixed.length > 0 && <ListPanel s={s} mark="link" tone="link" title="Ideas, beliefs and topics" right={near.reduce((n, l) => n + l.length, 0)} rows={counted(s, mixed)} />}</Row>,
    News({ s, n: SEVEN }),
    found?.panel,
    ...side(s, lists.filter((l): l is ListProps => !!l).sort((a, b) => b.rows.length - a.rows.length)),
  ]} /></div>;
}

/** The most linked items of every kind, around the theme they belong to. */
function around(s: Scope): { boxes: Box[]; above?: Box; below?: Box } {
  const TONE: Partial<Record<Kind, Group>> = { belief: 'rules', company: 'comp', topic: 'supply', gov: 'fund', place: 'own', person: 'rules', date: 'dates', forecast: 'forecasts' };
  const box = (kind: Kind, tone: Group): Box | undefined => { const l = LISTS.find(o => o.kind === kind)!, list = kind === 'fact' ? within(s, kind).filter(i => isNews(s, i)) : within(s, kind); return list.length ? { id: kind, tone, mark: l.icon, title: kind === 'fact' ? 'Latest news' : l.label, n: list.length, href: kind === 'fact' ? to('facts?type=news', s.theme) : listOf(s, kind), rows: list.slice(0, ROWS).map(i => ({ icon: i.icon, name: i.name, href: go({ ...s, view: 'explore' }, i, 'map'), right: i.kind === 'date' ? day(s.x, i.on!) : undefined })) } : undefined; };
  const leads = leadsOf(s), lead: Box | undefined = leads.length ? { id: 'leads', tone: 'supply', mark: 'idea', title: 'Where it leads', n: leads.length, rows: leads.slice(0, ROWS).map(l => { const i = itemAt(s, keyOf(s.x.m, l.thing)); return { icon: i.icon, name: i.name, href: go({ ...s, view: 'explore' }, i, 'map'), right: l.how[0] }; }) } : undefined;
  return { above: box('idea', 'ideas'), below: box('fact', 'facts'), boxes: [lead, ...(Object.entries(TONE) as [Kind, Group][]).map(([k, t]) => box(k, t))].filter((b): b is Box => !!b) };
}
