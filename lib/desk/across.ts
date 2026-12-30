/** The same company in the research and in an industry's own map. */
import { getIndustry } from '@/industries';
import { held, modelOf } from '@/lib/page';
import type { Thing } from './types';

const plain = (name: string) => name.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/ (inc|corp|corporation|ltd|limited|plc|llc|holdings)$/, '');

/** Where else on the site it has a page. Told by ticker, or by the same name. */
export async function elsewhere(t: Pick<Thing, 'name' | 'ticker'>): Promise<{ name: string; href: string }[]> {
  const found = await Promise.all((await held()).map(async h => {
    const ind = getIndustry(h.industry);
    if (!ind) return [];
    const { nodes } = await modelOf(ind, h), n = nodes.find(x => t.ticker && x.ticker?.toUpperCase() === t.ticker.toUpperCase()) ?? nodes.find(x => plain(x.name) === plain(t.name));
    return n ? [{ name: ind.sector, href: `/${ind.slug}/entities/${n.id}` }] : [];
  }));
  return found.flat();
}
