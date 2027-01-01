/** Which of the facts from articles a reader asked for, and only those of one page. A short count of each month says which months to open. */
import type { Found } from './store';

/** How many of one kind, on one day, with the same themes. */
export type Tally = [day: string, kind: string, themes: string[], n: number];
/** What is known about a month without opening it: the counts, and the few facts that speak to one of our items. */
export interface Brief { tally: Tally[]; about: Found[] }
export interface Want { /** Any of these. */ themes?: string[]; kind?: string; /** A day, or a month. */ when?: string }
export const PAGE = 50;

export function briefOf(all: Found[]): Brief {
  const n = new Map<string, Tally>();
  for (const f of all) { const themes = [...f.themes].sort(), k = `${f.on} ${f.kind} ${themes.join()}`, had = n.get(k); if (had) had[3]++; else n.set(k, [f.on, f.kind, themes, 1]); }
  return { tally: [...n.values()], about: all.filter(f => f.about && f.side) };
}
const fits = (w: Want, day: string, kind: string, themes: string[]) => (!w.kind || w.kind === kind) && (!w.when || day.startsWith(w.when)) && (!w.themes || w.themes.some(t => themes.includes(t)));
export const isFit = (w: Want) => (f: Found) => fits(w, f.on, f.kind, f.themes);
export const sum = (t: Tally[], w: Want = {}) => t.reduce((n, [day, kind, themes, k]) => n + (fits(w, day, kind, themes) ? k : 0), 0);
/** One page, newest first. Opens only the months that it takes from. */
export async function pageOf(months: { brief: Brief; open: () => Promise<Found[]> }[], w: Want, page: number): Promise<Found[]> {
  let skip = (page - 1) * PAGE;
  const out: Found[] = [];
  for (const m of months) {
    const n = sum(m.brief.tally, w);
    if (skip >= n) { skip -= n; continue; }
    out.push(...(await m.open()).filter(isFit(w)).slice(skip, skip + PAGE - out.length)); skip = 0;
    if (out.length === PAGE) break;
  }
  return out;
}
