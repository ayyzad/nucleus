import type { Metadata } from 'next';
import { Whole } from '@/components/explore/Whole';
import { open, type Lists } from '@/lib/explore/page';
import { whole } from '@/lib/explore/whole';

export const metadata: Metadata = { title: 'Whole map' };
export default async function Page({ searchParams }: Lists) { const { s } = await open('/network', searchParams), name = s.x.themes.find(t => t.id === s.theme)?.name; return <Whole key={s.theme ?? ''} {...whole(s)} title={name ? `Whole map of ${name}` : 'Whole map'} />; }
