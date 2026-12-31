/** Who and what stands on either side of a belief: people, companies, forecasts, ideas, facts and other beliefs. */
import type { Grade, Quote, Src } from '@/lib/desk/types';
import { key, linksOf, maker, type Explore, type Item } from './model';

export type Side = 'agree' | 'disagree';
/** `k` is missing for a view that has no page of its own. `quotes` are the words of a person, oldest first. */
export interface Holder { side: Side; k?: string; says?: string; by?: string; why?: string; src?: Src[]; quotes?: Quote[] }

export const gradeOf = (x: Explore, i: Item): Grade => x.d.grades.find(g => g.id === i.id)!;
/** Our own beliefs are built from data. The others are opinions that people have. */
export const isOurs = (x: Explore, i: Item) => !gradeOf(x, i).opinion;

/** Everything on both sides, in the order of the page: beliefs, those who said it, forecasts, ideas, views of banks, facts. */
export function holders(x: Explore, id: string): Holder[] {
  const g = x.d.grades.find(o => o.id === id)!, by = new Map<string, Holder>(), out: Holder[] = [];
  const put = (h: Holder) => { if (!out.some(o => o.side === h.side && h.k && o.k === h.k)) out.push(h); };
  for (const q of [...x.d.voices.quotes].sort((a, b) => a.on.localeCompare(b.on))) for (const o of q.sides) if (o.belief === id) {
    const k = maker(x, q.who), had = by.get(`${o.side} ${k}`);
    if (had) had.quotes!.push(q); else by.set(`${o.side} ${k}`, { side: o.side, k, why: o.why, quotes: [q] });
  }
  by.forEach(put);
  for (const t of g.takes ?? []) put(t.on ? { side: t.side, why: t.why, src: t.src, k: (['forecast', 'idea', 'belief', 'fact'] as const).map(o => key(o, t.on!)).find(k => x.item.has(k)) } : t);
  for (const o of x.d.grades) for (const t of o.takes ?? []) if (t.on === id) put({ side: t.side, k: key('belief', o.id), why: t.why, src: t.src });
  for (const [side, ids] of [['agree', g.for], ['disagree', g.against]] as const) for (const f of ids) put({ side, k: key('fact', f) });
  const rank = (h: Holder) => (h.quotes ? 1 : !h.k ? 4 : { belief: 0, forecast: 2, idea: 3 }[h.k.slice(0, h.k.indexOf(':'))] ?? 5);
  return out.sort((a, b) => rank(a) - rank(b));
}
export const count = (x: Explore, i: Item) => { const all = holders(x, i.id), agree = all.filter(h => h.side === 'agree').length; return { agree, disagree: all.length - agree }; };
/** Contested beliefs, our own first, then those with the most on both sides. */
export const contested = (x: Explore, items: Item[]) => items.filter(i => gradeOf(x, i).stand === 'contested').map(i => ({ i, ...count(x, i) })).sort((a, b) => +isOurs(x, b.i) - +isOurs(x, a.i) || Math.min(b.agree, b.disagree) - Math.min(a.agree, a.disagree));
/** The beliefs an item has a view on. An idea also stands on the beliefs it is based on. */
export function stands(x: Explore, i: Item) {
  const out = new Map<string, Side | 'based'>();
  for (const l of linksOf(x, i.key, 'agree', 'disagree')) if (l.to.startsWith('belief:')) out.set(l.to, l.group as Side);
  // whoever makes a forecast takes the side of the forecast
  for (const l of linksOf(x, i.key, 'forecasts')) if (l.to.startsWith('forecast:') && i.id === x.d.calls.find(c => key('forecast', c.id) === l.to)?.who) for (const o of linksOf(x, l.to, 'agree', 'disagree')) if (!out.has(o.to)) out.set(o.to, o.group as Side);
  if (i.kind === 'idea') for (const l of linksOf(x, i.key, 'ideas')) if (l.to.startsWith('belief:') && !out.has(l.to)) out.set(l.to, 'based');
  return [...out].map(([k, view]) => ({ k, view }));
}
