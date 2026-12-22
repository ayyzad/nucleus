import Link from 'next/link';
import { redirect } from 'next/navigation';
import { industries } from '@/industries';
import { held } from '@/lib/page';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const have = new Set((await held()).map(h => h.industry)), list = industries.filter(i => have.has(i.slug));
  if (!list.length) redirect('/setup');
  if (list.length === 1) redirect(`/${list[0].slug}`);
  return (
    <main className="page">
      <h1>Industries</h1>
      <div className={`cells ${list.length % 3 ? 'c2' : 'c3'}`}>
        {list.map(i => <Link className="topic" key={i.slug} href={`/${i.slug}`}><h3>{i.sector}</h3><p>{i.description}</p></Link>)}
      </div>
    </main>
  );
}
