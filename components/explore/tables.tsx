/** Tables of facts, links, quotes and companies. Each one turns research into the plain rows that live.tsx opens and closes. */
import type { Fact, Quote } from '@/lib/desk/types';
import { hostOf } from '@/lib/desk/model';
import { maker, linkCount, linksOf, source, type Item, type Link } from '@/lib/explore/model';
import { go, type Scope } from '@/lib/explore/scope';
import { Book, day, FACT_COLS, factRow, itemAt, joined, linksCell, siteOf } from './build';
import { Rows, type Cell, type Col, type RowOf } from './live';

type FactCol = 'fx' | 'mentions' | 'links';
/** Facts, one to a row. A column that would only hold dashes is left out. */
export function FactTable({ s, facts, self, label, cols = ['fx', 'mentions', 'links'], extra = [] }: { s: Scope; facts: Fact[]; self?: string; label: string; cols?: FactCol[]; extra?: Item[] }) {
  const book = new Book(s), rows = [...extra.map(i => saidRow(s, book, i, cols)), ...facts.map(f => factRow(s, book, f, { self, cols }))];
  const used = cols.filter((c, n) => c !== 'fx' || rows.some(r => { const x = r.cells[n + 1]; return x.t === 'fx' && x.v.length > 0; })), at = [0, ...used.map(c => cols.indexOf(c) + 1)];
  return <Rows label={label} cols={[FACT_COLS.text, ...used.map(c => FACT_COLS[c])]} rows={rows.map(r => ({ ...r, cells: at.map(n => r.cells[n]) }))} names={book.names} />;
}
/** A dated forecast in the same columns: who made it stands where a fact has what it mentions. */
function saidRow(s: Scope, book: Book, i: Item, cols: FactCol[]): RowOf {
  const c = s.x.d.calls.find(o => o.id === i.id)!, by = maker(s.x, c.who), src = c.src[0];
  const cell: Record<FactCol, Cell> = { fx: { t: 'fx', v: [] }, mentions: { t: 'chips', v: s.x.item.has(by) ? [book.add(by)] : [] }, links: { t: 'links', of: [book.links(i.key)], own: 1 } };
  return { id: i.id, href: go(s, i), cells: [{ t: 'text', v: i.full, day: `By ${day(s.x, c.by)}`, src: src && { url: src.url, host: hostOf(src.url) } }, ...cols.map(k => cell[k])] };
}

/** Whatever is linked to one item: its name, how it is linked, and what is known about that link. */
export function LinkTable({ s, self, links, label }: { s: Scope; self: Item; links: Link[]; label: string }) {
  const book = new Book(s);
  book.add(self.key);
  const rows = joined(s, links).map(({ i, links: ls, note }): RowOf => ({ id: i.key, href: go(s, i), cells: [
    { t: 'name', k: book.add(i.key), about: note ? i.about : undefined, tag: i.ticker, src: siteOf(s, i) },
    { t: 'tie', k: self.key, v: ls.map(l => (l.when === 'past' ? [l.back, 1] : [l.back])) }, { t: 'text', v: note ?? i.about ?? '', soft: 1 }] }));
  return <Rows label={label} cols={[{ name: 'Name', w: 310 }, { name: 'Link', w: 266 }, { name: 'What we know', w: 600, late: true }]} rows={rows} names={book.names} />;
}

/** Items of one kind with what each is and where one of its links leads. */
export function ItemTable({ s, items, label, about = 'What it is', links = 'Links' }: { s: Scope; items: Item[]; label: string; about?: string; links?: string }) {
  const book = new Book(s), rows = items.map((i): RowOf => ({ id: i.key, href: go(s, i), cells: [{ t: 'name', k: book.add(i.key), tag: i.ticker, src: siteOf(s, i) }, { t: 'text', v: i.about ?? '', soft: 1 }, { t: 'links', of: [book.links(i.key)], own: 1 }] }));
  return <Rows label={label} cols={[{ name: 'Name', w: 300 }, { name: about, w: 560, late: true }, { name: links, w: 316 }]} rows={rows} names={book.names} />;
}
/** Only names and how much is linked to each. For a panel beside others. */
export function NameTable({ s, items, label, right = i => linkCount(s.x, i.key), head = 'Links' }: { s: Scope; items: Item[]; label: string; right?: (i: Item) => string | number; head?: string }) {
  const book = new Book(s), rows = items.map((i): RowOf => ({ id: i.key, href: go(s, i), cells: [{ t: 'name', k: book.add(i.key), about: i.about, src: siteOf(s, i) }, { t: 'num', v: right(i) }] }));
  return <Rows label={label} cols={[{ name: 'Name', w: 3 }, { name: head, w: 1, right: true }]} rows={rows} names={book.names} />;
}

export const TURNED = { right: ['Right', 'supports', 'supports'], wrong: ['Wrong', 'wrong', 'contradicts'], mixed: ['Partly right', 'changed', 'facts'], late: ['Late', 'late', 'facts'], open: ['Still open', 'open', 'facts'] } as const;
const said = (q: Quote, s: Scope) => (q.on.length < 10 ? q.on : day(s.x, q.on));
/** Exact words: who said them, about which belief, and how it turned out. */
export function QuoteTable({ s, quotes, who, turned, label }: { s: Scope; quotes: Quote[]; /** Name the speaker. */ who?: boolean; turned?: boolean; label: string }) {
  const book = new Book(s), cols: Col[] = [{ name: 'Quote', w: 446 }, ...(who ? [{ name: 'Said by', w: 200 }] : []), { name: 'Belief', w: 330 }, ...(turned ? [{ name: 'How it turned out', w: 200, late: true }] : []), { name: 'Said', w: 130, right: true }];
  const rows = quotes.map((q): RowOf => {
    const w = q.turned && TURNED[q.turned], how = q.changed?.how ?? q.checked?.how, fx = q.sides.filter(x => s.x.item.has(`belief:${x.belief}`));
    return { id: q.id, href: go(s, who ? itemAt(s, `person:${q.who}`) : fx[0] ? itemAt(s, `belief:${fx[0].belief}`) : itemAt(s, `person:${q.who}`)), cells: [
      { t: 'text', v: `“${q.words}”`, more: q.where ? [q.where] : undefined, src: source(q.src) }, ...(who ? [{ t: 'chips' as const, v: [book.add(`person:${q.who}`)] }] : []),
      { t: 'fx', v: fx.map(x => [x.side === 'agree' ? 'Agrees' : 'Disagrees', x.side === 'agree' ? 'supports' : 'contradicts', x.side, [book.add(`belief:${x.belief}`)]]) },
      ...(turned ? [q.changed ? { t: 'badge' as const, v: 'Changed', mark: 'changed' as const, tone: 'facts' as const, more: how } : w ? { t: 'badge' as const, v: w[0], mark: w[1], tone: w[2], more: how } : { t: 'text' as const, v: '' }] : []), { t: 'num', v: said(q, s) }] };
  });
  return <Rows label={label} cols={cols} rows={rows} names={book.names} />;
}
/** People with where they work and what they think. */
export function PeopleTable({ s, items }: { s: Scope; items: Item[] }) {
  const book = new Book(s), beliefs = (k: string, side: 'agree' | 'disagree') => [...new Set(linksOf(s.x, k, side).map(l => book.add(l.to)))];
  const rows = items.map((i): RowOf => ({ id: i.key, href: go(s, i), cells: [{ t: 'name', k: book.add(i.key), about: s.x.profile.get(i.id)?.role ?? i.about }, linksCell(book, i.key), { t: 'chips', v: beliefs(i.key, 'agree') }, { t: 'chips', v: beliefs(i.key, 'disagree') }] }));
  return <Rows label="People" cols={[{ name: 'Name', w: 254 }, { name: 'Links', w: 316 }, { name: 'Agrees with', w: 303, late: true }, { name: 'Disagrees with', w: 303, late: true }]} rows={rows} names={book.names} />;
}
