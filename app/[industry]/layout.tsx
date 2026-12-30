import type { ReactNode } from 'react';
import { industries } from '@/industries';
import { CardDrawer } from '@/components/Card';
import { IndustryProvider, type IndustryCtx } from '@/components/ctx';
import { Shell } from '@/components/Shell';
import { BANDS } from '@/lib/model';
import { nav } from '@/lib/nav';
import { heldDesk } from '@/lib/desk/page';
import { held, load, onFirstVisit, type PageProps } from '@/lib/page';

export const generateStaticParams = onFirstVisit;
/** A save refreshes every page at once. Without one there is nothing new to show, so a page is only looked at again after a day. */
export const revalidate = 86_400;

export default async function Layout({ children, params }: PageProps & { children: ReactNode }) {
  const { m, ind, base } = await load(params), have = new Set((await held()).map(h => h.industry));
  const ctx: IndustryCtx = {
    slug: ind.slug, base, name: ind.name, sector: ind.sector, asOf: m.asOf, line: `${ind.sector} industry map`, find: 'Company, ticker, person, plant or topic', watch: true, lanes: [...m.lanes, ...BANDS], categories: ind.edgeCategories,
    lens: ind.lens, scopes: ind.scopes.map(s => ({ id: s.id, label: s.label })), focus: ind.focus ? { name: ind.focus.name, slug: ind.focus.slug } : null, sample: ind.sample,
  };
  return <IndustryProvider value={ctx}><CardDrawer><Shell nav={nav(ind)} industries={industries.filter(i => have.has(i.slug)).map(i => ({ slug: i.slug, sector: i.sector }))} research={await heldDesk() ? 'open' : 'owner'}>{children}</Shell></CardDrawer></IndustryProvider>;
}
