/**
 * Finds things by their words and by what they mean, in one go. The words catch names, tickers and rare terms; the meaning
 * catches what is about the same thing in other words. Neither alone did as well in our test as the two together.
 */
import { alike, isWord, meaning, plain } from './meaning';

/** What can be found: the words of its name and ticker count most, then what it says, then the names of what it is linked to. */
export interface Doc { id: string; name: string; ticker?: string | null; /** What sort of thing it is, for the ranking model. */ kind?: string; text?: string; near?: string[]; /** The topics it is in, by id. One that fits lifts what is in it. */ within?: string[]; /** How many links it has: of two that fit alike, the better known comes first. */ links?: number }
export interface Hit { id: string; /** How well it fits, about 0 to 1.4. The same scale in every part of the site. */ fit: number }
export interface Finder { docs: Doc[]; at: Float32Array[]; /** Each word, and how much it counts in which item. */ words: Map<string, Map<number, number>>; /** A shortened word, as it is most often written. */ whole: Map<string, string> }

/** How much the words count beside the meaning. */
const WORDS = 0.4;
/** Below this nothing fits: made-up words and subjects we have nothing on end here. */
const LEAST = 0.3, /** And against the best one. */ SHARE = 0.4;
/** How much a topic lifts what is in it, how much of that goes by its number of links, and what a topic gains when it is named in full. */
const LIFT = 0.9, KNOWN = 0.7, NAMED = 1.6;
const SMALL = new Set('a an and are as at be by for from in is it its of on or that the to was were will with who what how why not than more'.split(' '));

/** Without the endings of plurals, verbs and doers, so mines, mine and mining meet, and so do enriched, enricher and enrichment. */
export function stem(w: string) {
  for (const [end, now] of [['ies', 'y'], ['sses', 'ss'], ['ing', ''], ['ed', ''], ['es', ''], ['s', '']]) if (w.endsWith(end) && !w.endsWith('ss') && w.length - end.length >= 3) { w = w.slice(0, -end.length) + now; break; }
  for (const end of ['ment', 'er']) if (w.endsWith(end) && w.length - end.length >= 5) return w.slice(0, -end.length);
  return w;
}
const split = (s: string) => (plain(s).match(/[a-z0-9]+/g) ?? []).filter(w => !SMALL.has(w));

export function finder(docs: Doc[]): Finder {
  const words = new Map<string, Map<number, number>>(), written = new Map<string, Map<string, number>>();
  docs.forEach((d, i) => {
    for (const [s, weight] of [[d.name, 5], [d.ticker ?? '', 5], [d.text ?? '', 1.5], [d.near?.join(' ') ?? '', 0.4]] as const) {
      const list = split(s);
      for (const w of list) {
        const k = stem(w), had = words.get(k) ?? new Map<number, number>(), as = written.get(k) ?? new Map<string, number>();
        had.set(i, (had.get(i) ?? 0) + weight / (1 + list.length / 25)); words.set(k, had);
        as.set(w, (as.get(w) ?? 0) + 1); written.set(k, as);
      }
    }
  });
  return { docs, words, at: docs.map(d => meaning(`${d.name}. ${d.text ?? ''}`)), whole: new Map([...written].map(([k, as]) => [k, [...as].sort((a, b) => b[1] - a[1])[0][0]])) };
}

/** Whether one word becomes the other with this many letters added, left out, changed or swapped. */
export function near(a: string, b: string, most: number) {
  if (Math.abs(a.length - b.length) > most) return false;
  let two: number[] = [], one = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + +(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1);
    }
    two = one; one = row;
  }
  return one[b.length] <= most;
}

/** The words we have for one that was typed, and how sure each is. A word cut short counts, and one with a typo if nothing else fits. */
function meant(f: Finder, w: string): Map<string, number> {
  const k = stem(w), out = new Map<string, number>();
  for (const have of f.words.keys()) if (have === k) out.set(have, 1); else if (k.length > 2 && have.startsWith(k)) out.set(have, 0.6);
  // a real word that we have nothing on is not a typo
  if (!out.size && w.length > 3 && !/\d/.test(w) && !isWord(w)) for (const have of f.words.keys()) if (have[0] === k[0] && near(have, k, k.length > 7 ? 2 : 1)) out.set(have, 0.5);
  return out;
}

export function find(f: Finder, typed: string, most = 30): Hit[] {
  const asked = split(typed), n = f.docs.length;
  if (!n || !typed.trim()) return [];
  const by = new Float64Array(n), found = new Uint8Array(n), rare = (k: string) => Math.log(1 + n / f.words.get(k)!.size);
  let best = 0;
  // the model knows only whole words, so half a word or a typo is first made into the one it most likely is
  const said = asked.map(w => {
    const ways = meant(f, w), one = new Map<number, number>();
    let top = 0, as = w, often = 0;
    for (const [k, sure] of ways) {
      top = Math.max(top, sure * rare(k));
      const docs = f.words.get(k)!;
      if (docs.size > often) { often = docs.size; as = f.whole.get(k)!; }
      for (const [i, x] of docs) one.set(i, Math.max(one.get(i) ?? 0, sure * rare(k) * x / (x + 1.2)));
    }
    best += top || Math.log(1 + n);
    for (const [i, x] of one) { by[i] += x; found[i]++; }
    return isWord(w) ? w : as;
  });
  const to = meaning(said.join(' ') || typed);
  const own = f.docs.map((d, i) => alike(f.at[i], to) + (best ? WORDS * (by[i] / best) * (found[i] / asked.length) : 0));
  // a topic that is named in the search is what was asked for, and so is what is in it
  const top = Math.max(...own), have = new Set(asked.map(stem));
  if (top < LEAST) return [];
  f.docs.forEach((d, i) => {
    const name = d.within?.includes(d.id) ? split(d.name).map(stem) : [];
    // a common word says little: in "reactor parts makers" it is the parts that count
    if (name.length && name.every(k => have.has(k))) own[i] += NAMED * (name.reduce((n, k) => n + rare(k), 0) / best) ** 2;
  });
  const topic = new Map(f.docs.map((d, i) => [d.id, own[i]])), linked = Math.log(2 + Math.max(...f.docs.map(d => d.links ?? 0)));
  const all = f.docs.map((d, i) => {
    const lift = Math.max(0, ...(d.within ?? []).map(t => topic.get(t) ?? 0));
    return { id: d.id, fit: own[i] + LIFT * lift * (1 - KNOWN + KNOWN * Math.log(1 + (d.links ?? 0)) / linked) };
  }).sort((a, b) => b.fit - a.fit).slice(0, most);
  // back to the scale of the other parts of the site, which have nothing lifted
  return all.filter(h => h.fit >= LEAST && h.fit >= SHARE * top).map(h => ({ id: h.id, fit: Math.round(h.fit * top / all[0].fit * 1000) / 1000 }));
}
