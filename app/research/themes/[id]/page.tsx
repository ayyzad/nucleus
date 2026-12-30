import { notFound } from 'next/navigation';
import { Home } from '@/components/explore/Home';
import { open, titled, type One } from '@/lib/explore/page';

export const generateMetadata = titled('themes', 'theme');
export default async function ThemePage({ params, searchParams }: One) {
  const { id } = await params, { s } = await open(`/themes/${id}`, searchParams, id);
  if (s.theme !== id) notFound();
  return <Home s={s} />;
}
