import type { Metadata } from 'next';
import { Guide } from '@/components/explore/Guide';
import { open, type Lists } from '@/lib/explore/page';
import { sum } from '@/lib/found/pick';
import { foundMonths } from '@/lib/live';

export const metadata: Metadata = { title: 'How This All Works' };
export default async function HowItWorks({ searchParams }: Lists) { const { s } = await open('/how-it-works', searchParams); return <Guide s={s} read={sum((await foundMonths()).flatMap(m => m.brief.tally))} />; }
