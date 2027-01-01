import type { ReactNode } from 'react';
import { industries } from '@/industries';
import { IndustryProvider, type IndustryCtx } from '@/components/ctx';
import { Frame } from '@/components/explore/Frame';
import { readable } from '@/lib/desk/page';
import { foundMenu, menu, tabs } from '@/lib/explore/menu';
import { explore } from '@/lib/explore/model';
import { DESK } from '@/lib/nav';
import { foundMonths } from '@/lib/live';
import { held } from '@/lib/page';

/** The frame shows nothing of the research to someone who may not read it: each page then asks for the password itself. */
export default async function Layout({ children }: { children: ReactNode }) {
  const m = await readable(), have = new Set((await held()).map(h => h.industry)), x = m && explore(m), found = x ? await foundMonths() : [];
  const areas = industries.filter(i => have.has(i.slug)).map(i => [i.slug, i.sector] as [string, string]);
  const ctx: IndustryCtx = {
    slug: DESK.slice(1), base: DESK, sector: 'All research', find: 'Company, topic, idea, person or fact', watch: false, asOf: m?.asOf ?? '',
    lanes: [], categories: [], lens: {}, scopes: [], focus: null, sample: !!m?.sample,
  };
  return <IndustryProvider value={ctx}><Frame menu={x ? foundMenu(x, menu(x), found.flatMap(f => f.brief.tally)) : []} themes={x ? tabs(x) : []} briefs={!!x?.d.briefs.length} industries={areas} areas={[[DESK.slice(1), 'All research'], ...areas]}>{children}</Frame></IndustryProvider>;
}
