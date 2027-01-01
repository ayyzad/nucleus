/** Turns items and links into the pieces of components/explore/parts.tsx and the rows of live.tsx. */
import { hostOf } from '@/lib/desk/model';
import type { Fact } from '@/lib/desk/types';
import { daysBetween, fmtDate } from '@/lib/format';
import { linkCount, linksOf, seen, source, themesOf, ties, type Explore, type Item, type Link } from '@/lib/explore/model';
import { degrees } from '@/lib/places';
import { go, to, type Scope } from '@/lib/explore/scope';
import type { Cell, Names, RowOf } from './live';
import type { Name } from './parts';

export const itemAt = (s: Scope, k: string) => s.x.item.get(k)!;
export const nameOf = (s: Scope, i: Item | string): Name & { href: string } => { const it = typeof i === 'string' ? itemAt(s, i) : i; return { icon: it.icon, name: it.name, href: it.kind === 'cause' ? to(it.path, s.theme) : go(s, it) }; };
/** A day without its year where the year is clear from today. */
export const day = (x: Explore, on: string) => { const d = fmtDate(on), far = on.length < 10 || Math.abs(daysBetween(x.m.asOf, on)) > 330; return far ? d : d.replace(/ \d{4}$/, ''); };
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** Our own website, or else the page that says who they are. */
export const siteOf = (s: Scope, i: Item) => { const src = s.x.m.thing.get(i.id)?.src?.[0]?.url, url = i.site ?? src; return url ? { url, host: hostOf(url) } : null; };
/** Where a place is. Without a word on how good the point is, it counts as an approximate one. */
export const pointOf = (s: Scope, i: Item) => { const t = i.kind === 'place' ? s.x.m.thing.get(i.id) : undefined; return t?.lat === undefined || t.lon === undefined ? null : { lat: t.lat, lon: t.lon, exact: t.spot === 'exact' }; };
export const pointWords = (p: { lat: number; lon: number; exact: boolean }) => `${degrees(p.lat, p.lon, p.exact)}, ${p.exact ? 'exact' : 'approximate'}`;
export const chips = (s: Scope, i: Item): Name[] => themesOf(s.x, i).slice(0, 3).map(t => ({ icon: 'theme', name: t.name, href: to(`themes/${t.id}`) }));

/** A list of names that rows point into, filled while the rows are made. */
export class Book {
  names: Names = { i: {}, l: {} };
  constructor(private s: Scope) {}
  add(k: string) { if (!this.names.i[k]) { const n = nameOf(this.s, k); this.names.i[k] = [n.icon, n.name, n.href]; } return k; }
  /** A name without a page of its own. */
  loose(name: string, icon: Name['icon']) { const k = `at:${name}`; this.names.i[k] ??= [icon, name]; return k; }
  /** Also its links to other things with a name. */
  links(k: string, last?: RegExp, most = 12) {
    this.add(k);
    if (k.startsWith('person:')) return this.person(k);
    // what another column shows already comes after the rest
    if (!this.names.l[k]) { const had = ties(this.s.x, k), all = last ? [...had.filter(l => !last.test(l.to)), ...had.filter(l => last.test(l.to))] : had; this.names.l[k] = { n: all.length, rows: all.slice(0, most).map(l => (l.when === 'past' ? [l.say, this.add(l.to), 1] : [l.say, this.add(l.to)])) }; }
    return k;
  }
  /** Where someone works comes before what they think. */
  private person(k: string) {
    if (this.names.l[k]) return k;
    const all = ties(this.s.x, k), job = all.filter(l => l.group === 'comp'), rest = all.filter(l => l.group !== 'comp'), at = this.s.x.profile.get(k.slice(7))?.at ?? [];
    const row = (l: Link): Names['l'][string]['rows'][number] => (l.when === 'past' ? [l.say, this.add(l.to), 1] : [l.say, this.add(l.to)]);
    const work = [...job.map(row), ...at.map((a): Names['l'][string]['rows'][number] => (a.past ? ['used to work at', this.loose(a.name, 'gov'), 1] : ['works at', this.loose(a.name, 'gov')]))];
    this.names.l[k] = { n: all.length + at.length, rows: [...work.filter(r => !r[2]), ...work.filter(r => r[2]), ...rest.map(row)] };
    return k;
  }
}

const hash = (t: string) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/** The link to show while a row is closed: one that the text is about, or else a different one for each row. */
function pick(s: Scope, book: Book, f: Fact, of: string[]): [number, number] | undefined {
  const text = f.text.toLowerCase(), had = of.map((k, i) => [i, book.names.l[k]!.rows] as const).filter(([, r]) => r.length);
  if (!had.length) return undefined;
  for (const [i, rows] of had) { const j = rows.findIndex(([, k]) => { const n = itemAt(s, k).full.toLowerCase(), w = n.split(/[\s,]+/)[0]; return text.includes(n) || (w.length > 4 && itemAt(s, k).kind !== 'topic' && text.includes(w)); }); if (j >= 0) return [i, j]; }
  // what a topic is the topic of says little, so that comes last
  const says = had.map(([i, r]) => [i, r.map((_, j) => j).filter(j => r[j][0] !== 'topic of')] as const).filter(([, js]) => js.length), h = hash(f.id);
  if (!says.length) { const [i, rows] = had[h % had.length]; return [i, h % rows.length]; }
  const [i, js] = says[h % says.length];
  return [i, js[h % js.length]];
}

const isCountry = (s: Scope, k: string) => itemAt(s, k).word === 'Country';
type FactCol = 'fx' | 'mentions' | 'links';
/** One fact as a row. `self` is the item whose page it is on: it is not named again, unless the fact does nothing to anything else. */
export function factRow(s: Scope, book: Book, f: Fact, { self, cols = ['fx', 'mentions', 'links'] }: { self?: string; cols?: FactCol[] } = {}): RowOf {
  const { x } = s, k = `fact:${f.id}`, every = x.effects.get(f.id) ?? [], rest = every.filter(e => e.on !== self), fx = rest.length ? rest : every;
  const groups = new Map<string, Extract<Cell, { t: 'fx' }>['v'][number]>();
  fx.forEach(e => { const g = `${e.word}|${e.on.split(':')[0]}`, had = groups.get(g); book.add(e.on); if (had) had[3].push(e.on); else groups.set(g, [e.word, e.mark, e.tone, [e.on]]); });
  const said = new Set(cols.includes('fx') ? fx.map(e => e.on) : []), ment = [...new Set((x.links.get(k) ?? []).map(l => l.to))].filter(t => t !== self && !said.has(t)).sort((a, b) => +isCountry(s, a) - +isCountry(s, b)).map(t => book.add(t));
  // a country is linked to everyone based there, so its links stand in only where there are no others
  const ends = [...new Set([...fx.map(e => e.on), ...ment])].filter(t => t !== self && !/^(cause|belief|forecast|lead):/.test(t)), near = ends.filter(t => !isCountry(s, t)), own = (near.length ? near : ends).map(t => book.links(t)).filter(t => book.names.l[t].n);
  const cell: Record<FactCol, Cell> = { fx: { t: 'fx', v: [...groups.values()] }, mentions: { t: 'chips', v: ment }, links: { t: 'links', of: own, at: pick(s, book, f, own) } };
  return { id: f.id, href: go(s, `facts/${f.id}`), cells: [{ t: 'text', v: f.text, day: day(x, f.on), ...(seen(f) && { read: 1 }), src: source(f.src) }, ...cols.map(c => cell[c])] };
}
export const FACT_COLS = { text: { name: 'What we know', w: 366 }, fx: { name: 'Effect', w: 288 }, mentions: { name: 'Mentions', w: 206, late: true }, links: { name: 'Links', w: 316, late: true } } as const;

/** Links to one page, with everything an item has in common with it under one name. */
export interface Joined { i: Item; links: Link[]; note?: string }
export function joined(s: Scope, links: Link[]): Joined[] {
  const by = new Map<string, Joined>();
  for (const l of links) { const had = by.get(l.to); if (had) { had.links.push(l); had.note ??= l.note; } else by.set(l.to, { i: itemAt(s, l.to), links: [l], note: l.note }); }
  return [...by.values()];
}
export const factsIn = (s: Scope, k: string, ...g: Parameters<typeof linksOf>[2][]) => linksOf(s.x, k, ...g).filter(l => l.to.startsWith('fact:')).map(l => s.x.m.fact.get(l.to.slice(5))!);
export const linkWord = (s: Scope, k: string) => plural(linkCount(s.x, k), 'link');
/** The dates of an item that are still to come. */
export const nextDates = (s: Scope, k: string) => linksOf(s.x, k, 'dates').map(l => itemAt(s, l.to)).filter(i => i.on! >= s.x.m.asOf.slice(0, i.on!.length));
/** The links of the row's own item. `last` names those that another column shows already. */
export const linksCell = (book: Book, k: string, last?: RegExp): Cell => ({ t: 'links', of: [book.links(k, last)], own: 1 });
