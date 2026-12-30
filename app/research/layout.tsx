import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { industries } from '@/industries';
import { CardDrawer } from '@/components/Card';
import { IndustryProvider, type IndustryCtx } from '@/components/ctx';
import { Shell } from '@/components/Shell';
import { readable } from '@/lib/desk/page';
import { DESK, deskNav } from '@/lib/nav';
import { held } from '@/lib/page';

export const metadata: Metadata = { robots: { index: false } };

/** The frame shows nothing of the research to someone who may not read it: each page then asks for the password itself. */
export default async function Layout({ children }: { children: ReactNode }) {
  const m = await readable(), have = new Set((await held()).map(h => h.industry));
  const ctx: IndustryCtx = {
    slug: DESK.slice(1), base: DESK, name: 'Nucleus', sector: 'All research', line: 'Investment research', find: 'Company, ticker, idea, test or topic', watch: false, asOf: m?.asOf ?? '',
    lanes: [], categories: m?.categories ?? [], lens: m?.lens ?? {}, scopes: [], focus: null, sample: !!m?.sample,
  };
  return <IndustryProvider value={ctx}><CardDrawer><Shell nav={m ? deskNav(m.d.programs) : []} industries={industries.filter(i => have.has(i.slug)).map(i => ({ slug: i.slug, sector: i.sector }))} research="owner">{children}</Shell></CardDrawer></IndustryProvider>;
}
