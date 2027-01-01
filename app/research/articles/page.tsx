import type { Metadata } from 'next';
import { Articles } from '@/components/explore/Articles';
import { open, type Lists } from '@/lib/explore/page';

export const metadata: Metadata = { title: 'Facts from articles' };
export default async function ArticlesPage({ searchParams }: Lists) { const { s, q } = await open('/articles', searchParams); return <Articles s={s} q={q} />; }
