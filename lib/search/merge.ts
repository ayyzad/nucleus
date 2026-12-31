/** The list in the search box: names at once, in the browser, and what the site finds by meaning as soon as it answers. */
import type { SearchItem } from '@/components/ctx';
import type { Hit } from './find';

const MOST = 30;
/** Things people look up by name. The start of a headline is no name. */
const HEADLINE = new Set(['News', 'Fact', 'Quote', 'Date', 'Forecast', 'Forecast by others', 'Cause', 'Video', 'Lead']);

/** How well a name or ticker fits what was typed. 0 is not at all. */
export function score(i: SearchItem, q: string): number {
  const n = i.name.toLowerCase(), t = i.ticker?.toLowerCase();
  if (t === q || n === q) return 100;
  if (n.startsWith(q)) return 80;
  if (t?.startsWith(q)) return 70;
  if (n.split(/[\s(/-]+/).some(w => w.startsWith(q))) return 60;
  if (n.includes(q)) return 40;
  return q.split(/\s+/).every(w => n.includes(w) || i.hint.toLowerCase().includes(w)) ? 20 : 0;
}
/** Another part of the site comes after the one being read. */
const AWAY = 25, FAR = 0.1;

/** `found` is what the site answered, best first, or null while it has not. */
export function listFor(items: SearchItem[], typed: string, found: Hit[] | null): SearchItem[] {
  const q = typed.trim().toLowerCase();
  if (!q) return items.filter(i => i.focus || i.hint === 'Page').sort((a, b) => b.deg - a.deg).slice(0, 12);
  const named = items.map(i => ({ i, s: score(i, q) })).filter(x => x.s).map(x => (x.i.away ? { ...x, s: x.s - AWAY } : x)).sort((a, b) => b.s - a.s || b.i.deg - a.i.deg);
  if (!found) return named.slice(0, MOST).map(x => x.i);
  const by = new Map(items.map(i => [i.id, i])), sure = named.filter(x => score(x.i, q) === 100 || (score(x.i, q) === 80 && !HEADLINE.has(x.i.hint)));
  const fits = found.flatMap(h => { const i = by.get(h.id); return i ? [{ i, fit: h.fit - (i.away ? FAR : 0) }] : []; }).sort((a, b) => b.fit - a.fit);
  return [...new Set([...sure.map(x => x.i), ...fits.map(x => x.i), ...named.map(x => x.i)])].slice(0, MOST);
}
