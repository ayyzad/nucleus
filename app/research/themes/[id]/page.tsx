import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { foundIn } from '@/components/explore/Articles';
import { Home } from '@/components/explore/Home';
import { themeAt } from '@/lib/explore/model';
import { open, type One } from '@/lib/explore/page';
import { to } from '@/lib/explore/scope';

export async function generateMetadata({ params, searchParams }: One): Promise<Metadata> { const { id } = await params, { s } = await open(`/themes/${id}`, searchParams, id); return { title: themeAt(s.x, id)?.name ?? 'Themes' }; }
/** Themes come and go with the news, so the address of one that is gone leads to all of them. */
export default async function ThemePage({ params, searchParams }: One) {
  const { id } = await params, { s } = await open(`/themes/${id}`, searchParams, id);
  if (s.theme !== id) redirect(to('themes'));
  return <Home s={s} found={s.view === 'map' ? undefined : await foundIn(s)} />;
}
