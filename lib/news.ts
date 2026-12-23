/** News about the names in the data, and who else it reaches through the deals on file. */
import { createHash } from 'node:crypto';
import type { NewsItem } from '@/industries/types';
import { lensGroup } from './lens';
import type { Model } from './model';

/** A story's address on this site. */
export const storyKey = (x: Pick<NewsItem, 'url'>) => createHash('sha1').update(x.url).digest('hex').slice(0, 10);
export const storyOf = (m: Model, key: string) => (m.ind.picks.news ?? []).find(x => storyKey(x) === key);

const newest = (a: NewsItem, b: NewsItem) => b.date.localeCompare(a.date);
/** The latest about one entry, newest first. */
export const newsAbout = (m: Model, id: string, most = 5): NewsItem[] => (m.ind.picks.news ?? []).filter(x => x.about.includes(id)).sort(newest).slice(0, most);

/** The big stories of the last month, each about somebody the ones above it are not. */
export function headlines(m: Model, most = 6): NewsItem[] {
  const since = new Date(Date.parse(m.asOf) - 30 * 86_400_000).toISOString().slice(0, 10), named = new Set<string>();
  return (m.ind.picks.news ?? []).filter(x => x.top && x.date >= since).sort(newest).filter(x => { const fresh = !x.about.some(id => named.has(id)); if (fresh) x.about.forEach(id => named.add(id)); return fresh; }).slice(0, most);
}

export interface Reach { /** Those it is about, regulators and funders apart. */ who: string[]; gov: string[]; feeds: string[]; buys: string[]; rivals: string[]; partners: string[] }
/** One step out from a story: who supplies, buys from, competes with and partners those it is about. */
export function reach(m: Model, x: NewsItem): Reach {
  const state = (id: string) => ['agency', 'program'].includes(m.get(id).entity_type), some = x.about.filter(id => !state(id)), who = some.length ? some : x.about, gov = x.about.filter(id => !who.includes(id));
  const out: Reach = { who, gov, feeds: [], buys: [], rivals: [], partners: [] }, seen = new Set(x.about), side = { upstream: 'feeds', downstream: 'buys', rivals: 'rivals', partners: 'partners' } as const;
  // the closest tie wins, so a supplier that is also a partner is listed once
  for (const g of Object.keys(side) as (keyof typeof side)[]) for (const id of who) for (const r of m.rels.get(id)!) {
    const other = r.from_id === id ? r.to_id : r.from_id;
    if (r.modality === 'historical' || seen.has(other) || ['stage', 'person', 'country'].includes(m.get(other).entity_type) || lensGroup(m.ind.lens, { type: r.type, from: r.from_id }, id) !== g) continue;
    seen.add(other); out[side[g]].push(other);
  }
  return out;
}

/** Adds stories, one per page, and lets go of those that are no longer among the ten latest about anybody. */
export function addNews(old: NewsItem[], add: NewsItem[]): NewsItem[] {
  const by = new Map([...old, ...add].map(x => [x.url, x])), n = new Map<string, number>();
  return [...by.values()].sort(newest).filter(x => { const keep = x.about.some(id => (n.get(id) ?? 0) < 10); x.about.forEach(id => n.set(id, (n.get(id) ?? 0) + 1)); return keep; });
}
