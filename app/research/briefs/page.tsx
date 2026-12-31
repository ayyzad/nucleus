import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BriefPage, newestFirst } from '@/components/explore/Brief';
import { open, type Lists } from '@/lib/explore/page';

export const metadata: Metadata = { title: 'Briefs' };
/** The newest one. */
export default async function Briefs({ searchParams }: Lists) {
  const { s } = await open('/briefs', searchParams), b = newestFirst(s)[0];
  if (!b) notFound();
  return <BriefPage s={s} b={b} />;
}
