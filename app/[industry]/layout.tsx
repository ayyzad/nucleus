import type { ReactNode } from 'react';
import { industries } from '@/industries';
import { CardDrawer } from '@/components/Card';
import { IndustryProvider, type IndustryCtx } from '@/components/ctx';
import { IndustryFrame } from '@/components/explore/Frame';
import { BANDS } from '@/lib/model';
import { openDesk } from '@/lib/desk/page';
import { foundMenu, menu, tabs } from '@/lib/explore/menu';
import { explore } from '@/lib/explore/model';
import { foundMonths } from '@/lib/live';
import { DESK, nav } from '@/lib/nav';
import { held, load, onFirstVisit, type PageProps } from '@/lib/page';

export const generateStaticParams = onFirstVisit;
/** A save refreshes every page at once. Without one there is nothing new to show, so a page is only looked at again after a day. */
export const revalidate = 86_400;

export default async function Layout({ children, params }: PageProps & { children: ReactNode }) {
  const { m, ind, base } = await load(params), have = new Set((await held()).map(h => h.industry));
  const d = await openDesk(), x = d && explore(d), found = x ? await foundMonths() : [], areas = industries.filter(i => have.has(i.slug)).map(i => [i.slug, i.sector] as [string, string]);
  const ctx: IndustryCtx = {
    slug: ind.slug, base, sector: ind.sector, asOf: m.asOf, find: 'Company, ticker, person, plant or topic', watch: true, lanes: [...m.lanes, ...BANDS], categories: ind.edgeCategories,
    lens: ind.lens, scopes: ind.scopes.map(s => ({ id: s.id, label: s.label })), focus: ind.focus ? { name: ind.focus.name, slug: ind.focus.slug } : null, sample: ind.sample,
  };
  return <IndustryProvider value={ctx}><CardDrawer><IndustryFrame pages={nav(ind).flatMap(g => g.items)} menu={x ? foundMenu(x, menu(x), found.flatMap(f => f.brief.tally)) : []} themes={x ? tabs(x) : []} briefs={!!x?.d.briefs.length} industries={areas} areas={[...(x ? [[DESK.slice(1), 'All research'] as [string, string]] : []), ...areas]}>{children}</IndustryFrame></CardDrawer></IndustryProvider>;
}
