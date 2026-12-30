import type { ReactNode } from 'react';
import { industries } from '@/industries';
import { CardDrawer } from '@/components/Card';
import { IndustryProvider, type IndustryCtx } from '@/components/ctx';
import { Frame } from '@/components/explore/Frame';
import { readable } from '@/lib/desk/page';
import { menu, tabs } from '@/lib/explore/menu';
import { explore } from '@/lib/explore/model';
import { DESK } from '@/lib/nav';
import { held } from '@/lib/page';

/** The frame shows nothing of the research to someone who may not read it: each page then asks for the password itself. */
export default async function Layout({ children }: { children: ReactNode }) {
  const m = await readable(), have = new Set((await held()).map(h => h.industry)), x = m && explore(m);
  const ctx: IndustryCtx = {
    slug: DESK.slice(1), base: DESK, name: 'Nucleus', sector: 'All research', line: 'Investment research', find: 'Company, topic, idea, person or fact', watch: false, asOf: m?.asOf ?? '',
    lanes: [], categories: m?.categories ?? [], lens: m?.lens ?? {}, scopes: [], focus: null, sample: !!m?.sample,
  };
  return <IndustryProvider value={ctx}><CardDrawer><Frame menu={x ? menu(x) : []} themes={x ? tabs(x) : []} areas={[[DESK.slice(1), 'All research'], ...industries.filter(i => have.has(i.slug)).map(i => [i.slug, i.sector] as [string, string])]}>{children}</Frame></CardDrawer></IndustryProvider>;
}
