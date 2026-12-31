import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BriefPage } from '@/components/explore/Brief';
import { open, type Lists } from '@/lib/explore/page';

type P = Lists & { params: Promise<{ day: string }> };
async function find({ params, searchParams }: P) {
  const { day } = await params, { s } = await open(`/briefs/${day}`, searchParams), b = s.x.d.briefs.find(o => o.on === day);
  if (!b) notFound();
  return { s, b };
}
export const generateMetadata = async (p: P): Promise<Metadata> => ({ title: (await find(p)).b.title });
export default async function OneBrief(p: P) { return <BriefPage {...await find(p)} />; }
