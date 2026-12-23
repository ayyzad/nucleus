/**
 * Closes holes in the supply lines. Every line is followed both ways, from the first step to the end user; where it stops
 * because nobody is on file as the supplier or the customer, the lookup searches for that one link. A search that finds
 * nothing is noted, and made again a few months later, because deals keep being signed.
 */
import type { Coverage, Industry } from '@/industries/types';
import { lines, rubric } from '@/lib/coverage';
import { fmtDate } from '@/lib/format';
import { getModel } from '@/lib/model';
import { gapId } from '@/lib/updates/gaps';

type Side = 'suppliers' | 'customers';
export interface Missing { key: string; entity: string; side: Side; /** The step of the chain nobody is named for. */ step: string | null; /** How many supply lines stop here. */ stops: number; /** When it was last looked for. */ last: string }
/** Days before a search that found nothing is made again, and before it counts as having found nothing. */
const RETRY = 120, SETTLE = 2;
const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
const keyOf = (id: string, side: Side) => `chain:${id}:${side}`;

/** The links to look for today: those never looked for first, then those that break the most lines, then the oldest, then the best connected. */
export function missing(ind: Industry, today: string): Missing[] {
  if (!ind.coverage) return [];
  const m = getModel(ind), all = lines(m), own = new Map(all.map(l => [l.id, l])), checked = ind.picks.coverage?.checked ?? {}, out = new Map<string, Missing>();
  const add = (entity: string, side: Side, line: number) => {
    const key = keyOf(entity, side), had = out.get(key);
    if (had) { had.stops += line; return; }
    const links = own.get(entity)?.links ?? [], at = links.findIndex(l => l.mark === 'own'), end = links.findLastIndex(l => l.mark === 'own'), open = (l: typeof links[number]) => l.mark === 'todo' || l.mark === 'none';
    const step = at < 0 ? null : side === 'suppliers' ? links.slice(0, at).findLast(open)?.step : links.slice(end + 1).find(open)?.step;
    const { cursors } = ind.inbox, last = [cursors[key], cursors[`gap:${gapId(entity, side)}`], checked[entity]?.none?.[side] ? checked[entity].at : ''].filter(Boolean).sort().at(-1) ?? '';
    out.set(key, { key, entity, side, step: step ?? null, stops: line, last });
  };
  for (const l of all) for (const s of l.stops) {
    const side = s.side === 'back' ? 'suppliers' : 'customers', seen = checked[s.id];
    // a reason that is no search result, such as "it needs none", is final
    if (!s.why || seen?.none?.[side]) if (!seen?.na?.[side]) add(s.id, side, 1);
  }
  for (const r of rubric(m)) for (const side of ['suppliers', 'customers'] as const) if (r.cells.some(c => c.id === side && c.mark === 'todo')) add(r.id, side, 0);
  const deg = (id: string) => m.rels.get(id)?.length ?? 0;
  return [...out.values()].filter(x => !x.last || days(x.last, today) >= RETRY).sort((a, b) => +!!a.last - +!!b.last || b.stops - a.stops || a.last.localeCompare(b.last) || deg(b.entity) - deg(a.entity) || a.key.localeCompare(b.key));
}

/** Searches of the last days that brought no one, as notes for the Coverage page. Null when there are none. */
export function foundNobody(ind: Industry, today: string): Coverage['checked'] | null {
  const recent = Object.entries(ind.inbox.cursors).filter(([k, at]) => k.startsWith('chain:') && days(at, today) >= SETTLE && days(at, today) < RETRY);
  if (!recent.length || !ind.coverage) return null;
  const rows = new Map(rubric(getModel(ind)).map(r => [r.id, r])), out: Coverage['checked'] = {}, waiting = JSON.stringify(ind.inbox.held.filter(h => h.confirm).map(h => h.change));
  for (const [k, at] of recent) {
    const [, id, side] = k.split(':'), old = ind.picks.coverage?.checked[id]?.at ?? '';
    if (!rows.get(id)?.cells.some(c => c.id === side && c.mark === 'todo') || waiting.includes(`"${id}"`)) continue;
    out[id] = { at: [out[id]?.at ?? '', old, at].sort().at(-1)!, none: { ...out[id]?.none, [side]: `Searched the web on ${fmtDate(at)}. No page named one.` } };
  }
  return Object.keys(out).length ? out : null;
}
