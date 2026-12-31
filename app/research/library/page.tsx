import type { Metadata } from 'next';
import { Library } from '@/components/explore/Library';
import { industries } from '@/industries';
import { open, type Lists } from '@/lib/explore/page';
import { held } from '@/lib/page';

export const metadata: Metadata = { title: 'Library' };
export default async function LibraryPage({ searchParams }: Lists) {
  const { s } = await open('/library', searchParams), have = new Set((await held()).map(h => h.industry));
  const areas = industries.filter(i => have.has(i.slug)).map(i => ({ path: `/${i.slug}`, name: `${i.sector} industry`, about: 'Every company from the mine to the customer, and who pays whom', right: 'Its own area', holds: [{ name: 'Supply chain' }, { name: 'Investors and deals' }, { name: 'Map of plants and offices' }] }));
  return <Library s={s} areas={areas} />;
}
